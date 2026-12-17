
const baseURL =
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:3000';

export async function api(path, options = {}) {
  const response = await fetch(`${baseURL}${path}`, {
    credentials: 'include',
    ...options,
  });

  if (!response.ok) {
    const error = new Error(
      'Não foi possível concluir a operação.'
    );

    error.status = response.status;

    throw error;
  }

  return response.status === 204
    ? null
    : response.json();
}

export const jsonPost = (body) => ({
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(body),
});

export default api;
