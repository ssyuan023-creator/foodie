import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { ConfigProvider } from 'antd'; // 引入 Ant Design 配置组件
import Home from './Home';
import PostDetail from './PostDetail';
<Routes>
  <Route path="/" element={<Home />} />
  <Route path="/post/:id" element={<PostDetail />} /> {/* 👈 必须有这一行 */}
</Routes>
// 全局主题配置：米色 + 粉色
const themeConfig = {
  token: {
    colorPrimary: '#FF85A2', // 主题粉
    colorBgLayout: '#FFF8F0', // 背景米色
    colorText: '#4A3B32',     // 深咖色字
    borderRadius: 12,
  },
  components: {
    Button: { boxShadow: 'none' },
    Card: { boxShadow: '0 4px 12px rgba(255, 133, 162, 0.1)' }
  }
};

export default function App() {
  return (
    <ConfigProvider theme={themeConfig}>
      {/* 全屏背景色容器 */}
      <div style={{ width: '100%', minHeight: '100vh', backgroundColor: '#FFF8F0' }}>
        
        {/* 路由配置区 */}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/post/:id" element={<PostDetail />} />
        </Routes>
        
      </div>
    </ConfigProvider>
  );
}
