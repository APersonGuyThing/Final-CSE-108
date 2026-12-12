import { useState, useEffect, useCallback } from 'react';
import { api } from '../api';

export default function Feed() {
  const [posts, setPosts] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => api('/feed').then(setPosts).catch(() => {}), []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000); 
    return () => clearInterval(timer);
  }, [load]);

  const act = async (fn) => {
    try { await fn(); setError(''); load(); } catch (err) { setError(err.message); }
  };

  return (
    <>
      <form className="card" onSubmit={(e) => { e.preventDefault(); act(async () => { await api('/posts', 'POST', { body: text }); setText(''); }); }}>
        <textarea maxLength="280" placeholder="Write a post" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="row"><small>{280 - text.length} characters left</small><button>Post</button></div>
        {error && <p className="error">{error}</p>}
      </form>
      {posts.map((p) => (
        <article className="card" key={p.id}>
          <b>@{p.username}</b> <small>{new Date(p.created.replace(' ', 'T') + 'Z').toLocaleString()}</small>
          <p>{p.body}</p>
          <button className={p.liked ? 'liked' : 'ghost'} onClick={() => act(() => api(`/posts/${p.id}/like`, 'POST'))}>
            {p.liked ? 'Liked' : 'Like'} · {p.likes}
          </button>
        </article>
      ))}
      {!posts.length && <p className="muted">No posts yet. Write one above, or follow people on the People page.</p>}
    </>
  );
}
