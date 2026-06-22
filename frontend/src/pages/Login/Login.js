import "./Login.scss";
import "../../components/Common/Common.scss";
import React from "react";
import { useState } from "react";
import { login } from "../../services/UserServices";
import { useNavigate } from "react-router-dom";

const Login = () => {
    const navigate = useNavigate();
    const [showPassword, setShowPassword] = useState(false);

    const [formData, setFormData] = useState({
        email: "",
        password: "",
    });

    const showPasswordVisiblity = () => {
        setShowPassword(showPassword ? false : true);
    };

    const handleLogin = async () => {
        if (!formData.email || !formData.password) {
            alert("Please fill in email and password");
            return;
        }

        console.log("Current formData:", formData);

        try {
            const response = await login(formData);

            console.log("Login response:", response.data);

            if (response.data?.success) {
                const { user, tokens } = response.data.data;

                localStorage.setItem("accessToken", tokens.accessToken);
                localStorage.setItem("refreshToken", tokens.refreshToken);
                localStorage.setItem("user", JSON.stringify(user));
                if (user.role === "user") navigate("/");
                else navigate("/users");
            }
        } catch (error) {
            console.error("Login error:", error);
            console.log("Backend error:", error.response?.data);
            alert("Login failed!");
        }
    };

    const handleRegister = () => {
        navigate("/register");
    };

    const handlePressEnter = (event) => {
        if (event.code === "Enter") {
            handleLogin();
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-decoration auth-decoration-left" />
            <div className="auth-decoration auth-decoration-right" />

            <div className="auth-shell">
                <div className="auth-hero">
                    <span className="auth-kicker">Smart Garden</span>
                    <h1>Grow smarter, from anywhere.</h1>
                    <p>
                        Monitor your garden, control devices, and keep every
                        plant comfortable with a calm connected dashboard.
                    </p>
                    <div className="auth-stats">
                        <div>
                            <strong>24/7</strong>
                            <span>Sensor care</span>
                        </div>
                        <div>
                            <strong>Auto</strong>
                            <span>Irrigation</span>
                        </div>
                    </div>
                </div>

                <div className="auth-card text-center">
                    <span className="auth-card-icon">
                        <i className="fa fa-leaf" />
                    </span>
                    <h4>Welcome back</h4>
                    <p className="auth-subtitle">Sign in to manage your garden.</p>

                    <input
                        type="email"
                        className="form-control auth-input"
                        placeholder="Email"
                        value={formData.email}
                        onChange={(event) => {
                            setFormData({
                                ...formData,
                                email: event.target.value,
                            });
                        }}
                    />

                    <div className="position-relative">
                        <input
                            type={showPassword ? "text" : "password"}
                            className="form-control auth-input"
                            placeholder="Password"
                            value={formData.password}
                            onChange={(event) => {
                                setFormData({
                                    ...formData,
                                    password: event.target.value,
                                });
                            }}
                            onKeyDown={(event) => handlePressEnter(event)}
                        />
                        <i
                            className={`fa ${
                                showPassword ? "fa fa-eye-slash" : "fa fa-eye"
                            }`}
                            onClick={showPasswordVisiblity}
                            style={{
                                position: "absolute",
                                top: "50%",
                                right: "18px",
                                transform: "translateY(-50%)",
                                cursor: "pointer",
                                color: "#6f8c7b",
                            }}
                        />
                    </div>

                    <button className="btn auth-primary-btn" onClick={handleLogin}>
                        Sign in
                    </button>

                    <div className="login-divider">
                        <span>OR</span>
                    </div>

                    <span className="text-center">
                        <button
                            type="button"
                            className="register-account auth-link-button"
                            onClick={handleRegister}
                        >
                            Create new account
                        </button>
                    </span>
                </div>
            </div>
        </div>
    );
};

export default Login;
