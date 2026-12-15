import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const MAX_DIMENSION = 1280; // photos are shrunk in the browser before upload

// Reads an image file, scales it down and returns it as a JPEG data URL.
const prepareImage = (file) =>
  new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; // PNGs with transparency would otherwise turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image')); };
    img.src = url;
  });

export default function Feed() {
  const [posts, setPosts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null); // data URL of the image attached to the draft post
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('everyone');
  const fileInput = useRef(null);
  const me = localStorage.username;

  const load = useCallback(
    () => api('/feed?filter=' + filter).then((p) => { setPosts(p); setLoaded(true); }).catch(() => {}),
    [filter]
  );

  useEffect(() => {
    setLoaded(false);
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (fn) => {
    try { await fn(); setError(''); load(); } catch (err) { setError(err.message); }
  };

  const chooseImage = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // lets the same file be picked again after removing it
    if (!file) return;
    try { setImage(await prepareImage(file)); setError(''); } catch (err) { setError(err.message); }
  };

  const submit = (e) => {
    e.preventDefault();
    act(async () => {
      await api('/posts', 'POST', { body: text, image });
      setText('');
      setImage(null);
    });
  };

  return (
    <>
      <form className="card" onSubmit={submit}>
        <textarea maxLength="280" placeholder="Write a post" value={text} onChange={(e) => setText(e.target.value)} />
        {image && (
          <div className="preview">
            <img src={image} alt="Attachment preview" />
            <button type="button" className="ghost" onClick={() => setImage(null)}>Remove image</button>
          </div>
        )}
        <div className="row">
          <small>{280 - text.length} characters left</small>
          <div className="actions">
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={chooseImage} />
            <button type="button" className="ghost" onClick={() => fileInput.current.click()}>Add image</button>
            <button disabled={!text.trim() && !image}>Post</button>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
      </form>

      <div className="tabs">
        <button className={filter === 'everyone' ? '' : 'ghost'} onClick={() => setFilter('everyone')}>Everyone</button>
        <button className={filter === 'following' ? '' : 'ghost'} onClick={() => setFilter('following')}>Following</button>
      </div>

      {loaded && posts.length === 0 && (
        <p className="card muted">
          {filter === 'following'
            ? <>Nothing here yet. Follow people on the <Link to="/people">People page</Link> to fill this feed.</>
            : 'No posts yet. Be the first to post!'}
        </p>
      )}

      {posts.map((p) => (
        <article className="card" key={p.id}>
          <div className="row">
            <div>
              <b>@{p.username}</b> <small>{new Date(p.created.replace(' ', 'T') + 'Z').toLocaleString()}</small>
            </div>
            {p.username !== me && (
              <button className={p.following ? 'ghost small' : 'small'} onClick={() => act(() => api(`/users/${p.userId}/follow`, 'POST'))}>
                {p.following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>
          {p.body && <p>{p.body}</p>}
          {p.hasImage && <img className="post-image" src={`/api/posts/${p.id}/image`} alt={`Posted by @${p.username}`} loading="lazy" />}
          <button className={p.liked ? 'liked' : 'ghost'} onClick={() => act(() => api(`/posts/${p.id}/like`, 'POST'))}>
            {p.liked ? 'Liked' : 'Like'}{p.likes > 0 && ` · ${p.likes}`}
          </button>
        </article>
      ))}
    </>
  );
}
