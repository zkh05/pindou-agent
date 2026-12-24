/** 远程图片本地化加载：
 *  真机上 <image> 直连后端 PNG 会空白（wx.request 正常），
 *  统一先用 wx.request 拉二进制写入本地文件，再把本地路径交给 <image>。
 */

const cache = {};
const pending = {};

function hashCode(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function loadRemoteImage(url) {
  if (!url) return Promise.reject(new Error('empty url'));
  // 不支持本地文件环境（极老基础库）时退回直连
  if (!wx.env || !wx.env.USER_DATA_PATH) return Promise.resolve(url);
  if (cache[url]) return Promise.resolve(cache[url]);
  if (pending[url]) return pending[url];
  const filePath = `${wx.env.USER_DATA_PATH}/pd_${hashCode(url)}.png`;
  pending[url] = new Promise((resolve, reject) => {
    wx.request({
      url,
      method: 'GET',
      responseType: 'arraybuffer',
      timeout: 30000,
      success: (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300 || !res.data) {
          delete pending[url];
          reject(new Error(`图片下载失败 ${res.statusCode}`));
          return;
        }
        wx.getFileSystemManager().writeFile({
          filePath,
          data: res.data,
          success: () => {
            delete pending[url];
            cache[url] = filePath;
            resolve(filePath);
          },
          fail: (err) => {
            delete pending[url];
            reject(err);
          },
        });
      },
      fail: () => {
        delete pending[url];
        reject(new Error('图片下载失败'));
      },
    });
  });
  return pending[url];
}

module.exports = { loadRemoteImage };
