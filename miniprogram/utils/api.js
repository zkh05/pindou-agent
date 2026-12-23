/** 后端请求封装：统一 base、错误提示，页面里少写样板代码。 */

function base() {
  return getApp().globalData.apiBase;
}

function query(data) {
  if (!data) return '';
  const parts = Object.keys(data)
    .filter((k) => data[k] !== undefined && data[k] !== null && data[k] !== '')
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(data[k])}`);
  return parts.length ? '?' + parts.join('&') : '';
}

function request(method, path, data) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: base() + path,
      method,
      data,
      timeout: 60000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data);
        else reject(new Error((res.data && res.data.detail) || `请求失败 ${res.statusCode}`));
      },
      fail: () => reject(new Error('连不上后端，确认已启动 uvicorn')),
    });
  });
}

function upload(path, filePath, formData) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: base() + path,
      filePath,
      name: 'file',
      formData,
      timeout: 120000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(res.data));
          } catch (e) {
            reject(new Error('返回数据解析失败'));
          }
        } else {
          // 尽量透出后端的具体校验信息（如尺寸非法、图片无法解析），不要一律吞成同一句话
          let detail = '';
          try {
            const body = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
            detail = body && (body.detail || body.message);
          } catch (e) {
            detail = '';
          }
          reject(new Error(detail || '图片处理失败，换一张试试'));
        }
      },
      fail: () => reject(new Error('连不上后端，确认已启动 uvicorn')),
    });
  });
}

module.exports = {
  base,
  query,
  get: (path, data) => request('GET', path + query(data)),
  post: (path, data) => request('POST', path, data),
  put: (path, data) => request('PUT', path, data),
  del: (path, data) => request('DELETE', path + query(data)),
  upload,
  toast: (title, icon) => wx.showToast({ title, icon: icon || 'none' }),
};
