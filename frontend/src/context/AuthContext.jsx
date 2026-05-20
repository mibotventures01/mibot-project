import { createContext, useState, useContext, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (token && savedUser) {
      setUser(JSON.parse(savedUser));
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    try {
      /**
       * CRITICAL: FastAPI OAuth2PasswordRequestForm expects 
       * 'username' (not email) and 'password' as Form Data.
       */
      const formData = new FormData();
      formData.append('username', email);
      formData.append('password', password);

      // We add /api/ here because your axios.js baseURL is just http://localhost:8000
      const response = await api.post('/api/auth/login', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const { access_token, user_data, role } = response.data;

      // Use user_data from backend, or fallback to local construction
      const sessionUser = {
        ...(user_data || {}),
        role: role || user_data?.role
      };

      localStorage.setItem('token', access_token);
      localStorage.setItem('user', JSON.stringify(sessionUser));

      setUser(sessionUser);
      return true;
    } catch (error) {
      const errorMsg = error.response?.data?.detail || "Login failed";
      console.error("Login error:", errorMsg);
      throw new Error(errorMsg); // Throwing allows the Login component to catch it
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};