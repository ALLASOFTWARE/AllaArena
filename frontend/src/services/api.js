
const baseURL =
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:3000';

export async function api(path, options = {}) {
  // responseType 'blob' atende downloads; as demais respostas são JSON.
  const { responseType, ...request } = options;

  const response = await fetch(`${baseURL}${path}`, {
    credentials: 'include',
    ...request,
  });

if (!response.ok) {
  const error = new Error(
    'Não foi possível concluir a operação.'
  );

  error.status = response.status;

  if (response.status < 500) {
    try {
      const result = await response.json();

      if (
        typeof result.error === 'string' &&
        result.error.length <= 300
      ) {
        error.detail = result.error;
      }
    } catch {
      // Preserva a mensagem genérica.
    }
  }

  throw error;
}

  if (responseType === 'blob') return response.blob();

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
