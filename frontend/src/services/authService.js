
import { api, jsonPost } from './api.js';

export const authService = {
  login({ slug, email, password }) {
    return api(
      '/auth/login',
      jsonPost({
        slug: slug.trim(),
        email: email.trim(),
        password,
      })
    );
  },

  me() {
    return api('/auth/me');
  },

  csrf() {
    return api('/auth/csrf');
  },

  logout(csrfToken) {
    return api('/auth/logout', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': csrfToken,
      },
    });
  },

  changePassword(data, csrfToken) {
    const options = jsonPost(data);

    return api('/auth/password/change', {
      ...options,
      headers: { ...options.headers, 'X-CSRF-Token': csrfToken },
    });
  },

  forgotPassword({ slug, email }) {
    return api(
      '/auth/password/forgot',
      jsonPost({
        slug: slug.trim(),
        email: email.trim(),
      })
    );
  },

  resetPassword({ token, password, platform = false }) {
    return api(
      platform
        ? '/platform/auth/password/reset'
        : '/auth/password/reset',
      jsonPost({ token, password })
    );
  },
};

export default authService;
