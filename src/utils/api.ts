export function apiFetch(url, options = {}) {
  const token = options.token;
  const headers = {
    ...options.headers,
    ...(token ? { authorization: "Bearer " + token } : {})
  };
  const { token: _token, ...requestOptions } = options;
  return fetch(url, { ...requestOptions, headers });
}
