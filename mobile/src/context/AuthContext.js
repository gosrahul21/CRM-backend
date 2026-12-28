import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearCache } from '../lib/cache';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('crm_user')
      .then((saved) => {
        if (saved) {
          setUser(JSON.parse(saved));
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const login = async (data) => {
    await AsyncStorage.setItem('crm_token', data.token);
    await AsyncStorage.setItem('crm_user', JSON.stringify(data));
    setUser(data);
  };

  const logout = async () => {
    await AsyncStorage.multiRemove(['crm_token', 'crm_user']);
    clearCache();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, ready, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
