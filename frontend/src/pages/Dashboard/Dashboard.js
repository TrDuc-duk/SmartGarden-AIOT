import React, { useState, useEffect, useRef } from "react";
import { Container, Row, Col, Card, Badge, Spinner, Table, Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import {
    fetchGardens,
    fetchRealtimeGarden,
    fetchSensorLatest,
    fetchIrrigationLog,
} from "../../services/UserServices";
import "./Dashboard.scss";

const Dashboard = ({ isSidebarOpen }) => {
    const [gardens, setGardens] = useState([]);
    const [gardenDetails, setGardenDetails] = useState({});
    const [irrigationLogs, setIrrigationLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const socketRef = useRef(null);
    const navigate = useNavigate();

    const normalizeRealtimeStatus = (rawStatus) => {
        const status = rawStatus?.data || rawStatus;
        return status?.device || status || {};
    };

    const normalizeRealtimeSensors = (rawStatus, rawSensor) => {
        const status = rawStatus?.data || rawStatus;
        const sensor = rawSensor?.data || rawSensor;
        return status?.device?.sensors || sensor || {};
    };

    const initDashboard = async () => {
        try {
            const res = await fetchGardens();
            const list = res.data?.data || res.data || [];
            list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            setGardens(list);

            if (list.length > 0) {
                await Promise.all([
                    ...list.map((garden) => fetchInitialDetail(garden.id)),
                    fetchAllIrrigationData(list),
                ]);
            } else {
                setIrrigationLogs([]);
            }
        } catch (e) {
            console.error("Error loading gardens", e);
        } finally {
            setLoading(false);
        }
    };

    const fetchAllIrrigationData = async (gardenList) => {
        try {
            const gardenNames = {};
            gardenList.forEach((g) => gardenNames[g.id] = g.gardenName);

            const promises = gardenList.map((g) => fetchIrrigationLog(g.id));
            const results = await Promise.all(promises);

            let allLogs = [];
            results.forEach((res, index) => {
                const logs = res.data?.data || res.data || [];
                const gardenId = gardenList[index].id;
                const logsWithGarden = logs.map((log) => ({
                    ...log,
                    gardenName: gardenNames[gardenId] || `Garden #${gardenId}`,
                }));
                allLogs = [...allLogs, ...logsWithGarden];
            });

            allLogs.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
            setIrrigationLogs(allLogs.slice(0, 7));
        } catch (e) {
            console.error("Error fetching all irrigation logs", e);
        }
    };

    useEffect(() => {
        initDashboard();
    }, []);

    useEffect(() => {
        const socket = io("http://localhost:3000/garden", {
            transports: ["websocket", "polling"],
        });

        const currentGardens = gardens;

        socket.on("connect", () => {
            console.log("Dashboard connected:", socket.id);
            currentGardens.forEach((g) => {
                socket.emit("garden:join", { gardenId: Number(g.id) });
            });
        });

        socket.onAny((eventName, payload) => {
            if (eventName === "device:status" || eventName === "irrigation:update" || eventName.includes("pump")) {
                if (payload.gardenId) {
                    console.log("Event trigger:", eventName);
                    fetchAllIrrigationData(currentGardens);
                }
            }
        });

        socket.on("sensor:update", (data) => {
            setGardenDetails((prev) => ({
                ...prev,
                [data.gardenId]: {
                    ...prev[data.gardenId],
                    sensors: {
                        ...prev[data.gardenId]?.sensors,
                        ...data,
                    },
                },
            }));
        });

        socket.on("device:status", (data) => {
            setGardenDetails((prev) => ({
                ...prev,
                [data.gardenId]: {
                    ...prev[data.gardenId],
                    status: {
                        ...prev[data.gardenId]?.status,
                        ...data,
                    },
                },
            }));
        });

        socketRef.current = socket;

        return () => {
            if (socketRef.current) socketRef.current.disconnect();
        };
    }, [gardens]);

    const fetchInitialDetail = async (id) => {
        try {
            const [statusRes, sensorRes] = await Promise.all([
                fetchRealtimeGarden(id),
                fetchSensorLatest(id),
            ]);
            const statusPayload = statusRes.data?.data || statusRes.data;
            const sensorPayload = sensorRes.data?.data || sensorRes.data;
            updateGardenState(id, {
                status: normalizeRealtimeStatus(statusPayload),
                sensors: normalizeRealtimeSensors(statusPayload, sensorPayload),
            });
        } catch (e) {
            console.error(`Error initial fetch for garden ${id}`);
        }
    };

    const updateGardenState = (gardenId, newData) => {
        setGardenDetails((prev) => ({
            ...prev,
            [gardenId]: { ...prev[gardenId], ...newData },
        }));
    };

    if (loading) return (
        <div className="d-flex justify-content-center align-items-center vh-100">
            <Spinner animation="border" variant="success" />
        </div>
    );

    return (
        <div className={`dashboard-wrapper ${isSidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
            <Container className="dashboard-container py-5">
                <div className="dashboard-hero d-flex justify-content-between align-items-center mb-4">
                    <div>
                        <span className="dashboard-kicker">Eco Smart Control</span>
                        <h2 className="fw-bold">My Smart Gardens</h2>
                        <p className="dashboard-subtitle mb-0">
                            Track garden health, realtime sensors, and irrigation activity in one calm workspace.
                        </p>
                    </div>
                    <div className="d-flex gap-2">
                        <Button className="dashboard-sync-btn rounded-pill px-4" onClick={() => initDashboard()}>
                            <i className="fa fa-refresh me-2"></i> Full Sync
                        </Button>
                    </div>
                </div>

                <Row className="g-4 mb-5">
                    {gardens.map((garden) => {
                        const detail = gardenDetails[garden.id];
                        const sensor = detail?.sensors;
                        const status = detail?.status;

                        return (
                            <Col key={garden.id} xl={4} md={6}>
                                <Card
                                    className="garden-card border-0 h-100 shadow-hover"
                                    onClick={() => navigate(`/sensors/${garden.id}`)}
                                    style={{ cursor: "pointer", transition: "0.3s" }}
                                >
                                    <Card.Body className="p-4">
                                        <div className="d-flex justify-content-between align-items-start mb-3">
                                            <div>
                                                <div className="garden-icon mb-2">
                                                    <i className="fa fa-leaf"></i>
                                                </div>
                                                <h5 className="fw-bold m-0">{garden.gardenName}</h5>
                                            </div>
                                            <Badge className={status?.isConnected ? "status-badge online" : "status-badge offline"}>
                                                {status?.isConnected ? "Online" : "Offline"}
                                            </Badge>
                                        </div>

                                        <div className="sensor-brief d-flex justify-content-between rounded p-3 mb-3">
                                            <div className="text-center">
                                                <div className="small text-muted">Temp</div>
                                                <div className="fw-bold sensor-temp">{sensor?.temperature ?? "--"}°C</div>
                                            </div>
                                            <div className="text-center">
                                                <div className="small text-muted">Air Humid</div>
                                                <div className="fw-bold sensor-air">{sensor?.airHumidity ?? "--"}%</div>
                                            </div>
                                            <div className="text-center">
                                                <div className="small text-muted">Soil</div>
                                                <div className="fw-bold sensor-soil">{sensor?.soilMoisture ?? "--"}%</div>
                                            </div>
                                        </div>

                                        <div className="device-status d-flex gap-3">
                                            <div className={`status-tag ${status?.isPumpOn ? "active" : ""}`}>
                                                <i className={`fa fa-tint me-1 ${status?.isPumpOn ? "fa-spin" : ""}`}></i>
                                                Pump: {status?.isPumpOn ? "WATERING" : "OFF"}
                                            </div>
                                            <div className={`status-tag ${status?.isLedOn ? "active" : ""}`}>
                                                <i className="fa fa-sun-o me-1"></i> LED: {status?.isLedOn ? "ON" : "OFF"}
                                            </div>
                                        </div>
                                    </Card.Body>
                                </Card>
                            </Col>
                        );
                    })}
                </Row>

                <div className="section-heading d-flex align-items-center gap-2 mb-3">
                    <span><i className="fa fa-tint"></i></span>
                    <h4 className="fw-bold mb-0">Recent Irrigation Logs</h4>
                </div>
                <Card className="irrigation-log-card border-0 overflow-hidden">
                    <Table hover responsive className="align-middle mb-0">
                        <thead>
                            <tr className="text-muted small">
                                <th className="ps-4">START TIME</th>
                                <th>GARDEN</th>
                                <th>MODE</th>
                                <th>DURATION</th>
                                <th>STATUS</th>
                                <th className="pe-4">NOTES</th>
                            </tr>
                        </thead>
                        <tbody>
                            {irrigationLogs.length > 0 ? (
                                irrigationLogs.map((log) => (
                                    <tr key={log.id}>
                                        <td className="ps-4">
                                            <div className="fw-bold">{new Date(log.startTime).toLocaleTimeString()}</div>
                                            <div className="text-muted x-small">{new Date(log.startTime).toLocaleDateString()}</div>
                                        </td>
                                        <td>
                                            <span className="fw-bold text-dark small">{log.gardenName}</span>
                                        </td>
                                        <td>
                                            <Badge className="mode-badge">
                                                {log.mode}
                                            </Badge>
                                        </td>
                                        <td>{log.duration ? `${log.duration}s` : "---"}</td>
                                        <td>
                                            <span className={`fw-bold ${log.status === "completed" ? "text-success" : "text-warning"}`}>
                                                ● {log.status.toUpperCase()}
                                            </span>
                                        </td>
                                        <td className="text-muted pe-4 small">{log.note || "System Auto"}</td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="5" className="text-center py-4 text-muted">No irrigation records found.</td>
                                </tr>
                            )}
                        </tbody>
                    </Table>
                </Card>
            </Container>
        </div>
    );
};

export default Dashboard;
