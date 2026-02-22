import React, { createContext, useState, useEffect, useContext } from 'react';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [trialInfo, setTrialInfo] = useState(null);
    const [hasRegisteredUser, setHasRegisteredUser] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        checkRegistration();
    }, []);

    const checkRegistration = async () => {
        try {
            if (window.api) {
                // Check if ANY users exist (to decide Register vs Login page)
                const usersExist = await window.api.checkUsersExist();
                setHasRegisteredUser(usersExist);

                // Check if there is an ACTIVE session (to auto-login)
                const activeUser = await window.api.getUser();
                if (activeUser) {
                    setUser(activeUser);
                }

                // Fetch trial status
                const license = await window.api.checkLicense();
                if (license.isTrial) {
                    setTrialInfo(license);
                }
            } else {
                // Determine if we have stored credentials on mobile (e.g. valid session)
                const mobileUser = localStorage.getItem('mobileUser');
                if (mobileUser) {
                    setUser(JSON.parse(mobileUser));
                }
                // Assume registration is complete on mobile to force login screen
                setHasRegisteredUser(true);
            }
        } catch (error) {
            console.error("Error checking registration:", error);
        } finally {
            setLoading(false);
        }
    };

    const login = async (email, password) => {
        try {
            if (window.api) {
                const authenticatedUser = await window.api.loginUser({ email, password });
                if (authenticatedUser) {
                    setUser(authenticatedUser);
                    return true;
                }
            } else {
                // Mobile Login Logic (Mock for now since no backend API)
                // In production, this would call an API endpoint
                if (email && password) {
                    const mockUser = { email, name: 'Mobile User', role: 'admin' };
                    setUser(mockUser);
                    localStorage.setItem('mobileUser', JSON.stringify(mockUser));
                    return true;
                }
            }
            return false;
        } catch (error) {
            console.error("Login failed:", error);
            return false;
        }
    };

    const register = async (userData) => {
        try {
            await window.api.registerUser(userData);
            setUser(userData);
            setHasRegisteredUser(true);
            return true;
        } catch (error) {
            console.error("Registration failed:", error);
            return false;
        }
    };

    const [businessProfile, setBusinessProfile] = useState(() => {
        const saved = localStorage.getItem('businessProfile');
        return saved ? JSON.parse(saved) : null;
    });

    const updateBusinessProfile = (profile) => {
        setBusinessProfile(profile);
        localStorage.setItem('businessProfile', JSON.stringify(profile));
    };

    const logout = async () => {
        if (window.api) {
            await window.api.logoutUser();
        }
        localStorage.removeItem('mobileUser');
        setUser(null);
    };

    const checkLicenseStatus = async () => {
        if (window.api) {
            const license = await window.api.checkLicense();
            setTrialInfo(license);
            return license;
        }
    };

    return (
        <AuthContext.Provider value={{ user, trialInfo, hasRegisteredUser, loading, login, register, logout, businessProfile, updateBusinessProfile, checkLicenseStatus }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
