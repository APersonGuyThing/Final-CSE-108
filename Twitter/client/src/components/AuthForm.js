import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

export default function AuthForm({ mode, onAuth }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const isLogin = mode === 'login';

  const submit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/' + mode, 'POST', form);
      localStorage.token = d.token;
      localStorage.username = d.username;
      onAuth(d.username); // App then redirects to the feed
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form className="card auth" onSubmit={submit}>
      <h2>{isLogin ? 'Log in to Twitter' : 'Create your Twitter account'}</h2>
      <input placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
      <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      {error && <p className="error">{error}</p>}
      <button>{isLogin ? 'Log in' : 'Sign up'}</button>
      <Link to={isLogin ? '/signup' : '/login'}>{isLogin ? 'No account yet? Sign up' : 'Already have an account? Log in'}</Link>
    </form>
  );
}
