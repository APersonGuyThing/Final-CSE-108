import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

export default function People() {
  const [users, setUsers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => api('/users').then(setUsers).catch(() => {}).finally(() => setLoaded(true)), []);

  useEffect(() => { load(); }, [load]);

  const toggleFollow = async (id) => {
    try { await api(`/users/${id}/follow`, 'POST'); setError(''); load(); } catch (err) { setError(err.message); }
  };

  return (
    <>
      <h2>People</h2>
      <p className="muted">Follow people to see their posts in your Following feed.</p>
      {error && <p className="error">{error}</p>}
      {loaded && users.length === 0 && <p className="card muted">No one else has signed up yet.</p>}
      {users.map((u) => (
        <div className="card row" key={u.id}>
          <div>
            <b>@{u.username}</b>
            <br />
            <small>{u.posts} {u.posts === 1 ? 'post' : 'posts'} · {u.followers} {u.followers === 1 ? 'follower' : 'followers'}</small>
          </div>
          <button className={u.following ? 'ghost' : ''} onClick={() => toggleFollow(u.id)}>
            {u.following ? 'Unfollow' : 'Follow'}
          </button>
        </div>
      ))}
      {users.length > 0 && !users.some((u) => u.following) && (
        <p className="muted">Once you follow someone, <Link to="/">head to the feed</Link> and pick the Following tab.</p>
      )}
    </>
  );
}
