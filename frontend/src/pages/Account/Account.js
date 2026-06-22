import React, { useState, useEffect } from "react";
import { Row, Col, Card, Form, Button, Alert, Spinner } from "react-bootstrap";
import { fetchMe, updateProfile, changePassword } from "../../services/UserServices";
import "./Account.scss";

const Account = ({ isSidebarOpen }) => {
    const [user, setUser] = useState({ username: "", email: "", role: "" });
    const [loading, setLoading] = useState(true);
    const [editMode, setEditMode] = useState(false);
    const [status, setStatus] = useState({ type: "", message: "" });
    const [pwdData, setPwdData] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
    const [changePwdMode, setChangePwdMode] = useState(false);

    useEffect(() => {
        loadUserData();
    }, []);

    const loadUserData = async () => {
        try {
            setLoading(true);
            const res = await fetchMe();
            setUser(res.data.data);
        } catch (e) {
            setStatus({ type: "danger", message: "Failed to load profile data." });
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        try {
            await updateProfile({ username: user.username, email: user.email });
            setStatus({ type: "success", message: "Profile updated successfully!" });
            setEditMode(false);
        } catch (e) {
            setStatus({ type: "danger", message: "Update failed." });
        }
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        if (pwdData.newPassword !== pwdData.confirmPassword) {
            return setStatus({ type: "danger", message: "Passwords do not match!" });
        }
        try {
            await changePassword({
                currentPassword: pwdData.oldPassword,
                newPassword: pwdData.newPassword,
            });

            setStatus({ type: "success", message: "Password changed successfully!" });
            setPwdData({ oldPassword: "", newPassword: "", confirmPassword: "" });
            setChangePwdMode(false);
        } catch (e) {
            setStatus({ type: "danger", message: "Failed to change password." });
        }
    };

    if (loading) return (
        <div className="profile-loading">
            <Spinner animation="border" variant="info" />
            <p className="mt-2">Loading Profile...</p>
        </div>
    );

    return (
        <div className={`profile-page dashboard-wrapper ${isSidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
            <div className="profile-inner-container">
                <div className="profile-hero">
                    <div>
                        <span className="profile-kicker">Account Center</span>
                        <h2>Profile Settings</h2>
                        <p>Update your account information and password from one clean, centered workspace.</p>
                    </div>
                </div>

                {status.message && (
                    <Alert
                        variant={status.type}
                        className="profile-alert border-0 mb-4"
                        onClose={() => setStatus({ type: "", message: "" })}
                        dismissible
                    >
                        {status.message}
                    </Alert>
                )}

                <Row className="g-4 justify-content-center">
                    <Col lg={changePwdMode ? 7 : 8}>
                        <Card className="profile-card border-0 h-100">
                            <Card.Body className="p-4">
                                <div className="profile-card-header mb-4">
                                    <div className="profile-avatar">
                                        {user.username?.charAt(0)?.toUpperCase() || "U"}
                                    </div>
                                    <div className="profile-title">
                                        <h5 className="fw-bold mb-1">Account Details</h5>
                                        <p className="text-muted small mb-0">Manage your personal information</p>
                                    </div>
                                </div>

                                <div className="profile-action-bar mb-4">
                                    <Button
                                        className={`profile-action-btn ${editMode ? "is-muted" : ""}`}
                                        onClick={() => setEditMode(!editMode)}
                                    >
                                        <i className={`fa ${editMode ? "fa-times" : "fa-pencil"} me-2`}></i>
                                        {editMode ? "Cancel" : "Edit Profile"}
                                    </Button>
                                    <Button
                                        className={`profile-action-btn security ${changePwdMode ? "is-muted" : ""}`}
                                        onClick={() => setChangePwdMode(!changePwdMode)}
                                    >
                                        <i className="fa fa-key me-2"></i>
                                        {changePwdMode ? "Close Security" : "Change Password"}
                                    </Button>
                                </div>

                                <Form onSubmit={handleUpdateProfile}>
                                    <Form.Group className="mb-3">
                                        <Form.Label className="profile-label">Username</Form.Label>
                                        <Form.Control
                                            type="text"
                                            className="profile-input"
                                            value={user.username}
                                            disabled={!editMode}
                                            onChange={(e) => setUser({ ...user, username: e.target.value })}
                                        />
                                    </Form.Group>

                                    <Form.Group className="mb-3">
                                        <Form.Label className="profile-label">Email Address</Form.Label>
                                        <Form.Control
                                            type="email"
                                            className="profile-input"
                                            value={user.email}
                                            disabled={!editMode}
                                            onChange={(e) => setUser({ ...user, email: e.target.value })}
                                        />
                                    </Form.Group>

                                    <Form.Group className="mb-4">
                                        <Form.Label className="profile-label">Role</Form.Label>
                                        <div className="d-flex mt-1">
                                            <span className="profile-role-badge">
                                                {user.role?.toUpperCase()}
                                            </span>
                                        </div>
                                    </Form.Group>

                                    {editMode && (
                                        <Button type="submit" className="profile-save-btn w-100">
                                            Save Changes
                                        </Button>
                                    )}
                                </Form>
                            </Card.Body>
                        </Card>
                    </Col>

                    {changePwdMode && (
                        <Col lg={5} className="profile-security-col">
                            <Card className="profile-card security-card border-0 h-100">
                                <Card.Body className="p-4">
                                    <div className="profile-card-header mb-4">
                                        <div className="profile-avatar security-avatar">
                                            <i className="fa fa-lock"></i>
                                        </div>
                                        <div className="profile-title">
                                            <h5 className="fw-bold mb-1">Change Password</h5>
                                            <p className="text-muted small mb-0">Keep your account protected</p>
                                        </div>
                                    </div>

                                    <Form onSubmit={handleChangePassword}>
                                        <Form.Group className="mb-3">
                                            <Form.Label className="profile-label">Current Password</Form.Label>
                                            <Form.Control
                                                type="password"
                                                placeholder="Enter current password"
                                                className="profile-input"
                                                value={pwdData.oldPassword}
                                                onChange={(e) => setPwdData({ ...pwdData, oldPassword: e.target.value })}
                                                required
                                            />
                                        </Form.Group>
                                        <Form.Group className="mb-3">
                                            <Form.Label className="profile-label">New Password</Form.Label>
                                            <Form.Control
                                                type="password"
                                                placeholder="New password"
                                                className="profile-input"
                                                value={pwdData.newPassword}
                                                onChange={(e) => setPwdData({ ...pwdData, newPassword: e.target.value })}
                                                required
                                            />
                                        </Form.Group>
                                        <Form.Group className="mb-4">
                                            <Form.Label className="profile-label">Confirm New Password</Form.Label>
                                            <Form.Control
                                                type="password"
                                                placeholder="Repeat new password"
                                                className="profile-input"
                                                value={pwdData.confirmPassword}
                                                onChange={(e) => setPwdData({ ...pwdData, confirmPassword: e.target.value })}
                                                required
                                            />
                                        </Form.Group>
                                        <Button type="submit" className="profile-save-btn security-save w-100">
                                            Confirm Change
                                        </Button>
                                    </Form>
                                </Card.Body>
                            </Card>
                        </Col>
                    )}
                </Row>
            </div>
        </div>
    );
};

export default Account;
