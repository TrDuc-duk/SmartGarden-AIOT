import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { registerAccount } from "../../services/UserServices";
import { toast } from "react-toastify";
import "../Login/Login.scss";
import "./Account.scss";

const Register = () => {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        username: "",
        email: "",
        password: "",
        confirmPassword: "",
    });

    const handleOnChange = (event, id) => {
        setFormData({
            ...formData,
            [id]: event.target.value,
        });
    };

    const handleRegister = async () => {
        const { username, email, password, confirmPassword } = formData;

        if (!username || !email || !password) {
            toast.error("Please fill in all required information!");
            return;
        }
        if (password !== confirmPassword) {
            toast.error("Password confirmation does not match!");
            return;
        }

        try {
            const dataToSubmit = {
                username: username.trim(),
                email: email.trim(),
                password: password,
            };

            const response = await registerAccount(dataToSubmit);

            if (response) {
                toast.success("Account created successfully!");
                navigate("/login");
            }
        } catch (error) {
            const errorMsg = error.response?.data?.message;
            toast.error(
                Array.isArray(errorMsg)
                    ? errorMsg[0]
                    : errorMsg || "Registration failed",
            );
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-decoration auth-decoration-left" />
            <div className="auth-decoration auth-decoration-right" />

            <div className="auth-shell auth-shell-register">
                <div className="auth-hero">
                    <span className="auth-kicker">Smart Garden</span>
                    <h1>Start your connected garden.</h1>
                    <p>
                        Create an account to organize gardens, track plant
                        health, and automate watering with clear realtime data.
                    </p>
                    <div className="auth-stats">
                        <div>
                            <strong>Live</strong>
                            <span>Dashboard</span>
                        </div>
                        <div>
                            <strong>Clean</strong>
                            <span>Control</span>
                        </div>
                    </div>
                </div>

                <div className="auth-card">
                    <span className="auth-card-icon">
                        <i className="fa fa-leaf" />
                    </span>
                    <h4 className="text-center">Create account</h4>
                    <p className="auth-subtitle text-center">
                        Set up your smart garden workspace.
                    </p>

                    <input
                        type="text"
                        className="form-control auth-input"
                        placeholder="Username (3-50 characters)"
                        value={formData.username}
                        onChange={(e) => handleOnChange(e, "username")}
                    />

                    <input
                        type="email"
                        className="form-control auth-input"
                        placeholder="Email (e.g. name@gmail.com)"
                        value={formData.email}
                        onChange={(e) => handleOnChange(e, "email")}
                    />

                    <input
                        type="password"
                        className="form-control auth-input"
                        placeholder="Password"
                        value={formData.password}
                        onChange={(e) => handleOnChange(e, "password")}
                    />

                    <input
                        type="password"
                        className="form-control auth-input"
                        placeholder="Confirm password"
                        value={formData.confirmPassword}
                        onChange={(e) => handleOnChange(e, "confirmPassword")}
                    />

                    <button className="btn auth-primary-btn" onClick={handleRegister}>
                        Register now
                    </button>

                    <div className="text-center mt-3">
                        <span className="auth-muted">Already have an account? </span>
                        <a href="/login" className="register-account">
                            Login here
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Register;
