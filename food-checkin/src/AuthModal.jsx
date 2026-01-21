import React, { useState, useEffect } from 'react';
import { Modal, Input, Button, message, Tabs } from 'antd';
import { UserOutlined, KeyOutlined, MailOutlined, SmileOutlined, RocketOutlined } from '@ant-design/icons';
import { supabase } from './supabaseClient';

export default function AuthModal({ open, onClose }) {
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('login');

  // 表单状态
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // 头像状态
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);

  // 每次弹窗打开时，尝试自动填充
  useEffect(() => {
    if (open) {
      const savedName = localStorage.getItem('myfoodapp_username');
      const savedPass = localStorage.getItem('myfoodapp_password');
      if (savedName) setUsername(savedName);
      if (savedPass) setPassword(savedPass);
    }
  }, [open]);

  const handleUsernameChange = (e) => {
    setUsername(e.target.value);
  };

  // ✅ 1. 处理文件选择 (修复报错 handleFileChange is not defined)
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  // ✅ 2. 上传头像到 Supabase Storage
  const uploadAvatar = async (userId) => {
    if (!avatarFile) return null;
    
    const filePath = `${userId}/${Date.now()}_avatar`;
    
    // 上传
    const { error } = await supabase.storage.from('avatars').upload(filePath, avatarFile);
    if (error) throw error;
    
    // 获取公开链接
    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return data.publicUrl;
  };

  // ✅ 3. 处理登录/注册逻辑 (修复顺序错误)
  const handleAuth = async () => {
    if (!username) return message.warning('请填写昵称 🐾');
    if (!password) return message.warning('请填写密码 🔑');

    // 注册模式下的校验
    if (mode === 'signup') {
      if (!email) return message.warning('注册需要填写邮箱哦 📧');
      if (password.length < 6) return message.warning('密码太短啦，至少6位 📏');
      if (!avatarFile) return message.warning('请先上传头像 📸（必填）');
    }

    setLoading(true);

        try {
      if (mode === 'signup') {
        // === 注册流程 ===
        
        // A. 注册账号
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: email,
          password: password,
          options: { data: { username: username } }
        });
        
        if (authError) throw new Error('注册失败：' + authError.message);

        // B. 上传头像 (拿到 userId 后)
        const avatarUrl = await uploadAvatar(authData.user.id);

        // ==========================================
        // C. 【关键修改】使用 RPC 特权函数写入资料
        // ==========================================
        console.log("正在尝试通过 RPC 写入资料...", authData.user.id); // 调试日志

        const { error: upsertError } = await supabase.rpc('create_profile', {
          _id: authData.user.id,
          _email: email,
          _username: username,
          _password: password,
          _avatar_url: avatarUrl
        });

        if (upsertError) {
            console.error("RPC写入失败详情:", upsertError); // 打印详细错误
            throw new Error('保存资料失败：' + upsertError.message);
        }
        // ==========================================

        // D. 成功
        message.success('注册成功！快去登录吧 🎉');
        setMode('login');
        setAvatarFile(null);
        setAvatarPreview(null);
        
      } else {
         // ... (登录逻辑保持不变)

        // === 登录流程 ===
        
        // A. 反查邮箱
        const { data: profile, error: searchError } = await supabase
          .from('profiles')
          .select('email')
          .eq('username', username)
          .single();

        if (searchError || !profile) {
          throw new Error('哎呀，找不到这个昵称，是不是还没注册呢!? 🐾');
        }

        // B. 登录
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: profile.email,
          password: password,
        });

        if (loginError) throw new Error('密码错误，再想想？🔑');

        // C. 成功
        localStorage.setItem('myfoodapp_username', username);
        localStorage.setItem('myfoodapp_password', password);
        
        message.success('欢迎回来！开饭啦 🍚');
        onClose();
      }
    } catch (err) {
      console.error(err);
      message.error(err.message || '发生未知错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} footer={null} onCancel={onClose} width={360} centered>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div style={{ fontSize: 24, marginBottom: 8 }}>
          {mode === 'login' ? '🥞' : '🍩'}
        </div>
        <div style={{ fontSize: 18, fontWeight: 'bold', color: '#333' }}>
          {mode === 'login' ? '欢迎回来' : '加入我们'}
        </div>
      </div>

      <div style={{ 
        display: 'flex', marginBottom: '20px', background: '#F5F5F5', 
        padding: '4px', borderRadius: '16px' 
      }}>
        <div 
          onClick={() => setMode('login')}
          style={{ 
            flex: 1, textAlign: 'center', padding: '10px', borderRadius: '14px', 
            cursor: 'pointer', fontWeight: 'bold', transition: 'all 0.3s',
            background: mode === 'login' ? 'white' : 'transparent',
            color: mode === 'login' ? '#FF85A2' : '#C0B0A0',
            boxShadow: mode === 'login' ? '0 4px 10px rgba(255,133,162,0.15)' : 'none'
          }}
        >
          凭昵称入场
        </div>
        <div 
          onClick={() => setMode('signup')}
          style={{ 
            flex: 1, textAlign: 'center', padding: '10px', borderRadius: '14px', 
            cursor: 'pointer', fontWeight: 'bold', transition: 'all 0.3s',
            background: mode === 'signup' ? 'white' : 'transparent',
            color: mode === 'signup' ? '#FF85A2' : '#C0B0A0',
            boxShadow: mode === 'signup' ? '0 4px 10px rgba(255,133,162,0.15)' : 'none'
          }}
        >
          新朋友登记
        </div>
      </div>

      {/* ✅ 修复的关键：添加隐藏的文件输入框 */}
      <input 
        id="avatarInput" 
        type="file" 
        accept="image/*" 
        onChange={handleFileChange} 
        style={{ display: 'none' }} 
      />

      {/* 注册时的头像上传区域 */}
      {mode === 'signup' && (
        <>
          <div 
            onClick={() => document.getElementById('avatarInput').click()}
            style={{ 
              width: 80, height: 80, background: '#fff', borderRadius: '50%', 
              margin: '0 auto 10px', overflow: 'hidden', display: 'flex', 
              alignItems: 'center', justifyContent: 'center', 
              border: '2px dashed #FF85A2', cursor: 'pointer' 
            }}
          >
            {avatarPreview ? (
              <img src={avatarPreview} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ textAlign: 'center', color: '#FF85A2', fontSize: '12px' }}>
                <SmileOutlined style={{ fontSize: '20px', display: 'block', marginBottom: 4 }} />
                选头像
              </div>
            )}
          </div>
          <div style={{ textAlign: 'center', fontSize: '12px', color: '#999', marginBottom: '20px' }}>
            点击上方圆圈上传头像
          </div>
        </>
      )}

      <Input 
        prefix={<UserOutlined style={{ color: '#ccc' }} />} 
        placeholder="你的昵称" 
        size="large"
        value={username}
        onChange={handleUsernameChange}
        maxLength={15}
        style={{ marginBottom: '16px', borderRadius: '16px', padding: '12px 16px' }} 
      />
      
      {mode === 'signup' && (
        <Input 
          prefix={<MailOutlined style={{ color: '#ccc' }} />} 
          placeholder="真实邮箱 (用于找回密码)" 
          size="large"
          value={email}
          onChange={e => setEmail(e.target.value)}
          style={{ marginBottom: '16px', borderRadius: '16px', padding: '12px 16px' }} 
        />
      )}

      <Input.Password 
        prefix={<KeyOutlined style={{ color: '#ccc' }} />} 
        placeholder="密码 (至少6位)" 
        size="large"
        value={password}
        onChange={e => setPassword(e.target.value)}
        style={{ marginBottom: '24px', borderRadius: '16px', padding: '12px 16px' }} 
      />

      <Button 
        type="primary" 
        block 
        size="large" 
        loading={loading}
        onClick={handleAuth}
        icon={mode === 'login' ? <RocketOutlined /> : <SmileOutlined />}
        style={{ 
          height: '48px', borderRadius: '16px', fontSize: '16px', fontWeight: 'bold',
          background: 'linear-gradient(90deg, #FF85A2, #FFAB91)', border: 'none',
          boxShadow: '0 4px 14px rgba(255,133,162,0.4)'
        }}
      >
        {mode === 'login' ? '出发！' : '立即注册'}
      </Button>

    </Modal>
  );
}
