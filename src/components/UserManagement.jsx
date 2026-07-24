import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Users, Plus, Edit, Trash2, Shield, UserPlus, X } from 'lucide-react';
import * as db from '../services/db';
import { showAlert, showConfirm } from '../services/nativeService';

const UserManagement = () => {
    const { t } = useLanguage();
    const [users, setUsers] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [formData, setFormData] = useState({
        username: '',
        email: '',
        password: '',
        permissions: ['/', '/pos', '/sales'] // default basic permissions
    });

    const allSections = [
        { path: '/', name: 'Dashboard' },
        { path: '/pos', name: 'POS' },
        { path: '/products', name: 'Products' },
        { path: '/sales', name: 'Sales History' },
        { path: '/expenses', name: 'Expenses' },
        { path: '/assets', name: 'Asset Management' },
        { path: '/hr', name: 'HR / Payroll' },
        { path: '/procurement', name: 'Procurement' },
        { path: '/manufacturing', name: 'Manufacturing' },
        { path: '/reports', name: 'Reports Hub' },
        { path: '/crm', name: 'CRM' }
    ];

    useEffect(() => {
        loadUsers();
    }, []);

    const loadUsers = async () => {
        const allUsers = await db.getAllUsers();
        setUsers(allUsers);
    };

    const handleSave = async () => {
        if (!formData.username || !formData.email || (!editingUser && !formData.password)) {
            showAlert('Error', 'Please fill all required fields');
            return;
        }

        try {
            if (editingUser) {
                await db.updateUser({ ...editingUser, ...formData, role: 'Staff' });
            } else {
                await db.addUser({ ...formData, role: 'Staff' });
            }
            setIsModalOpen(false);
            setEditingUser(null);
            setFormData({ username: '', email: '', password: '', permissions: ['/', '/pos', '/sales'] });
            loadUsers();
            showAlert('Success', editingUser ? 'User updated!' : 'User created!');
        } catch (error) {
            showAlert('Error', error.message);
        }
    };

    const handleEdit = (user) => {
        setEditingUser(user);
        setFormData({
            username: user.username,
            email: user.email,
            password: '', // don't show existing password
            permissions: user.permissions || ['/']
        });
        setIsModalOpen(true);
    };

    const handleTogglePermission = (path) => {
        setFormData(prev => {
            if (prev.permissions.includes(path)) {
                return { ...prev, permissions: prev.permissions.filter(p => p !== path) };
            } else {
                return { ...prev, permissions: [...prev.permissions, path] };
            }
        });
    };

    const handleDelete = async (id) => {
        const confirmed = await showConfirm('Delete User', 'Are you sure you want to delete this user?');
        if (confirmed) {
            try {
                await db.deleteUser(id);
                loadUsers();
                showAlert('Success', 'User deleted');
            } catch (error) {
                showAlert('Error', error.message);
            }
        }
    };

    return (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-8">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                    <Users className="text-blue-600" />
                    {t('userManagement') || 'User Management (RBAC)'}
                </h2>
                <button
                    onClick={() => {
                        setEditingUser(null);
                        setFormData({ username: '', email: '', password: '', permissions: ['/', '/pos', '/sales'] });
                        setIsModalOpen(true);
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors text-sm"
                >
                    <UserPlus size={18} />
                    {t('addUser') || 'Add User'}
                </button>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-gray-50 border-b border-gray-100">
                            <th className="p-3 text-sm font-bold text-gray-600">{t('username') || 'Username'}</th>
                            <th className="p-3 text-sm font-bold text-gray-600">{t('email')}</th>
                            <th className="p-3 text-sm font-bold text-gray-600">{t('role') || 'Access Type'}</th>
                            <th className="p-3 text-sm font-bold text-gray-600 text-right">{t('actions') || 'Actions'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map(u => (
                            <tr key={u.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                                <td className="p-3 font-medium text-gray-800">{u.username}</td>
                                <td className="p-3 text-gray-600">{u.email}</td>
                                <td className="p-3">
                                    {u.role === 'Admin' ? (
                                        <span className="px-2 py-1 rounded text-xs font-bold bg-purple-100 text-purple-700">
                                            <Shield size={10} className="inline mr-1" /> Full Admin
                                        </span>
                                    ) : (
                                        <span className="px-2 py-1 rounded text-xs font-bold bg-blue-100 text-blue-700">
                                            Custom Staff ({u.permissions?.length || 0} Sec)
                                        </span>
                                    )}
                                </td>
                                <td className="p-3 flex justify-end gap-2">
                                    <button onClick={() => handleEdit(u)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg">
                                        <Edit size={16} />
                                    </button>
                                    <button onClick={() => handleDelete(u.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg">
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                        <div className="flex justify-between items-center p-4 border-b border-gray-100">
                            <h3 className="font-bold text-lg text-gray-800">
                                {editingUser ? (t('editUser') || 'Edit User') : (t('addUser') || 'Add User')}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-800">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
                                <input
                                    type="text"
                                    value={formData.username}
                                    onChange={e => setFormData({ ...formData, username: e.target.value })}
                                    className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                                <input
                                    type="email"
                                    value={formData.email}
                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                    className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Password {editingUser && '(Leave blank to keep current)'}
                                </label>
                                <input
                                    type="password"
                                    value={formData.password}
                                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                                    className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-800 mb-2 border-b pb-2">Allowed Sections</label>
                                <div className="grid grid-cols-2 gap-3 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                                    {allSections.map(sec => (
                                        <label key={sec.path} className="flex items-center gap-2 cursor-pointer p-2 hover:bg-gray-50 rounded-lg border border-transparent hover:border-gray-200 transition-colors">
                                            <input 
                                                type="checkbox" 
                                                checked={formData.permissions.includes(sec.path)}
                                                onChange={() => handleTogglePermission(sec.path)}
                                                className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                                            />
                                            <span className="text-sm font-medium text-gray-700">{sec.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <button
                                onClick={handleSave}
                                className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 rounded-lg"
                            >
                                {t('save') || 'Save'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UserManagement;
