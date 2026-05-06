/**
 * ui.js - shared UI utilities
 */

const UI = (() => {
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icons = {
      info: 'i',
      success: 'ok',
      error: '!',
      warning: '!'
    };

    toast.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span>${escapeHTML(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease-out';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  function initTheme() {
    const saved = localStorage.getItem('ling_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    return saved;
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('ling_theme', next);
    return next;
  }

  function readStore(key, fallback = []) {
    try {
      const data = JSON.parse(localStorage.getItem(key) || 'null');
      return data ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeStore(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent('ling:store-updated', { detail: { key, value } }));
  }

  function initSidebar() {
    const sidebar = document.querySelector('.sidebar');
    const menuToggle = document.querySelector('.menu-toggle');
    if (!sidebar || !menuToggle) return;

    menuToggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    document.addEventListener('click', event => {
      if (window.innerWidth > 768 || !sidebar.classList.contains('open')) return;
      if (!sidebar.contains(event.target) && !menuToggle.contains(event.target)) sidebar.classList.remove('open');
    });
  }

  function initUserShell() {
    initTheme();
    initSidebar();

    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) themeToggle.addEventListener('click', toggleTheme);

    const userName = document.getElementById('user-name');
    if (userName && window.Auth?.getUser()) userName.textContent = Auth.getUser().name;

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => Auth.logout());
  }

  return {
    showToast,
    initTheme,
    toggleTheme,
    escapeHTML,
    readStore,
    writeStore,
    initSidebar,
    initUserShell
  };
})();

window.UI = UI;
