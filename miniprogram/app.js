App({
  globalData: {
    // 本地联调地址；真机调试时改成电脑的局域网 IP
    apiBase: "http://127.0.0.1:8000",
    sessionId: "mp-" + Math.random().toString(36).slice(2, 10),
  },
});
