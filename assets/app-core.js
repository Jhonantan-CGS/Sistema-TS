'use strict';
/* Cliente HTTP e utilitários compartilhados pela PTA e Formalização. */

window.AppCore = (() => {
  const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyFvLj8wq2gY0enpCiKPWewVpcj_LVWrt9w06Rz2wA582ZY0_GUWxr-gHDUMIQynbmv/exec';
  const CLIENT_ID_STORAGE = 'ptats_client_id';
  const APP_ID = 'PTA_GRUPO_SRF';

  function getClientId() {
    try {
      let id = localStorage.getItem(CLIENT_ID_STORAGE);
      if (!id) {
        id = (crypto && typeof crypto.randomUUID === 'function')
          ? crypto.randomUUID()
          : `client_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;
        localStorage.setItem(CLIENT_ID_STORAGE, id);
      }
      return id;
    } catch (_) {
      return `session_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;
    }
  }

  function endpoint() { return SCRIPT_URL; }

  /* ---------- API ---------- */
  async function api(action, payload = {}, options = {}) {
    const timeoutMs = options.timeoutMs || 45000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const body = Object.assign({ action, appId: APP_ID, clientId: getClientId() }, payload);

    if (window.google?.script?.run) {
      clearTimeout(timer);
      const result = await new Promise((resolve, reject) => {
        const deadline = setTimeout(() => reject(new Error('Tempo limite excedido ao contatar o servidor.')), timeoutMs);
        window.google.script.run
          .withSuccessHandler(value => { clearTimeout(deadline); resolve(value); })
          .withFailureHandler(error => { clearTimeout(deadline); reject(error); })
          .sistemaApi(body);
      });
      return unwrapResult(result);
    }

    let response;
    try {
      response = await fetch(SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: 'no-store'
      });
    } catch (error) {
      const failure = new Error(error.name === 'AbortError'
        ? 'Tempo limite excedido ao contatar o servidor.'
        : 'Sem comunicação com o servidor. Verifique a conexão.');
      failure.code = error.name === 'AbortError' ? 'timeout' : 'network';
      throw failure;
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    let result = null;
    try { result = JSON.parse(text); } catch (_) { /* tratado abaixo */ }
    if (!result || typeof result !== 'object') {
      const failure = new Error('Resposta inválida do servidor.');
      failure.code = 'invalid_response';
      failure.status = response.status;
      throw failure;
    }
    return unwrapResult(result, response.status);
  }

  function unwrapResult(result, status) {
    if (result?.status === 'success') return result;
    const failure = new Error(result?.message || 'Falha no servidor.');
    failure.code = result?.code || 'BACKEND_ERROR';
    failure.status = status;
    failure.data = result;
    throw failure;
  }

  let pdfLibraries;
  function ensurePdfLibraries() {
    if (!pdfLibraries) {
      pdfLibraries = loadPdfLibraries().catch(error => {
        pdfLibraries = undefined;
        throw error;
      });
    }
    return pdfLibraries;
  }

  async function loadPdfLibraries() {
    if (!window.jspdf?.jsPDF) await loadScript('./assets/vendor/jspdf.umd.min.js');
    if (!window.jspdf?.jsPDF) throw new Error('Biblioteca de PDF indisponível.');
    if (!window.jspdf.jsPDF.API?.autoTable) await loadScript('./assets/vendor/jspdf.plugin.autotable.min.js');
    if (!window.jspdf.jsPDF.API?.autoTable) throw new Error('Biblioteca de tabelas do PDF indisponível.');
  }

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Falha ao carregar a biblioteca de PDF. Tente novamente.'));
      };
      document.head.appendChild(script);
    });
  }

  /* ---------- Utilitários compartilhados ---------- */
  function escapeHtml(value = '') {
    return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  async function sha256Hex(buffer) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve({ base64, dataUrl: result });
      };
      reader.onerror = () => reject(reader.error || new Error('Falha ao ler o arquivo.'));
      reader.readAsDataURL(file);
    });
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    const units = ['KB', 'MB', 'GB'];
    let size = value / 1024;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
    return `${size.toFixed(1)} ${units[unit]}`;
  }

  function formatDateTimeBr(iso) {
    if (!iso) return 'Data desconhecida';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Data desconhecida';
    try {
      return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(date);
    } catch (_) {
      return date.toLocaleString('pt-BR');
    }
  }

  return {
    api, ensurePdfLibraries,
    getClientId, endpoint, escapeHtml, sha256Hex, readFileAsBase64, base64ToBytes,
    formatBytes, formatDateTimeBr
  };
})();
