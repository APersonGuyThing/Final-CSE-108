import { useState } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Feed from './pages/Feed';
import People from './pages/People';


export default function App() {
  const [user, setUser] = useState(localStorage.username || null);
  const navigate = useNavigate();
  const logout = () => { localStorage.clear(); setUser(null); navigate('/login'); };
  const members = (page) => (user ? page : <Navigate to="/login" replace />);
  const guests = (page) => (user ? <Navigate to="/" replace /> : page);

  return (
    <div className="app">
      <header>
        <h1>Twitter</h1>
        {user && (
          <nav>
            <NavLink to="/" end>Feed</NavLink>
            <NavLink to="/people">People</NavLink>
            <button className="ghost" onClick={logout}>Log out ({user})</button>
          </nav>
        )}
      </header>
      <Routes>
        <Route path="/" element={members(<Feed />)} />
        <Route path="/people" element={members(<People />)} />
        <Route path="/login" element={guests(<Login onAuth={setUser} />)} />
        <Route path="/signup" element={guests(<Signup onAuth={setUser} />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
