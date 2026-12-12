export const api = async (path, method = 'GET', body) => {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.token || '') },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (res.status === 401 && localStorage.token) {
    localStorage.clear(); // expired login: start over
    window.location.assign('/login');
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
};
