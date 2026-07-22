import React, { createContext, useState, useEffect, useContext } from 'react';
import * as db from '../services/db';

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
            // Check if ANY users exist (to decide Register vs Login page)
            const result = await db.default.find({
                selector: { type: 'user' }
            });
            setHasRegisteredUser(result.docs.length > 0);

            // Check if there is an ACTIVE session with "Remember Me" enabled
            const session = await db.getSettings('session');
            if (session && session.rememberMe && session.user) {
                setUser(session.user);
            }

            // Fetch trial status (Licensing is handled inside db.js)
            const license = await db.checkLicense();
            if (license.isTrial) {
                setTrialInfo(license);
            }
        } catch (error) {
            console.error("Error checking registration:", error);
        } finally {
            setLoading(false);
        }
    };

    const login = async (email, password, rememberMe = false) => {
        try {
            const authenticatedUser = await db.loginUser(email, password);
            if (authenticatedUser) {
                setUser(authenticatedUser);
                // Save session preference
                await db.saveSettings('session', {
                    rememberMe,
                    user: authenticatedUser,
                    lastLogin: new Date().toISOString()
                });
                return true;
            }
            return false;
        } catch (error) {
            console.error("Login failed:", error);
            return false;
        }
    };

    const register = async (userData) => {
        try {
            const id = Date.now().toString();
            await db.default.put({
                _id: `user_${id}`,
                type: 'user',
                ...userData,
                id
            });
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
        await db.logoutUser();
        setUser(null);
    };

    const checkLicenseStatus = async () => {
        const license = await db.checkLicense();
        setTrialInfo(license);
        return license;
    };

    return (
        <AuthContext.Provider value={{ user, trialInfo, hasRegisteredUser, loading, login, register, logout, businessProfile, updateBusinessProfile, checkLicenseStatus }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
