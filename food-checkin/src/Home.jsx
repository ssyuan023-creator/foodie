import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { Input, Select, Button, Avatar, Empty, Card, Dropdown, message ,Modal} from 'antd';
import { UserOutlined, PlusOutlined, SearchOutlined, StarFilled, LogoutOutlined, 
  LikeOutlined, LikeFilled, DislikeOutlined, DislikeFilled ,DeleteOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import AuthModal from './AuthModal';
import UploadModal from './UploadModal';

const RATINGS = ['夯', '顶级', '人上人', 'NPC', '拉完了'];

export default function Home() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  
  const [records, setRecords] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [filterRating, setFilterRating] = useState(null);
  const [userInteractions, setUserInteractions] = useState({});

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchRecords = async () => {
    let query = supabase
      .from('food_records')
      .select(`*, want_to_eat (count), stepped_on (count)`)
      .order('created_at', { ascending: false });

    if (searchText) query = query.ilike('shop_name', `%${searchText}%`);
    if (filterRating) query = query.eq('rating', filterRating);

    const { data, error } = await query;
    if (!error) {
      const formattedData = data.map(r => ({
        ...r,
        want_count: r.want_to_eat?.[0]?.count || 0,
        step_count: r.stepped_on?.[0]?.count || 0
      }));
      setRecords(formattedData || []);
      if (user) fetchUserInteractions(formattedData.map(r => r.id));
    }
  };

  const fetchUserInteractions = async (recordIds) => {
    if (!user || recordIds.length === 0) return;
    const { data: wants } = await supabase.from('want_to_eat').select('record_id').eq('user_id', user.id).in('record_id', recordIds);
    const { data: steps } = await supabase.from('stepped_on').select('record_id').eq('user_id', user.id).in('record_id', recordIds);
    const interactions = {};
    recordIds.forEach(id => {
      interactions[id] = {
        wanted: wants?.some(w => w.record_id === id) || false,
        stepped: steps?.some(s => s.record_id === id) || false
      };
    });
    setUserInteractions(interactions);
  };

  useEffect(() => { fetchRecords(); }, [searchText, filterRating, isUploadModalOpen, user]);
// 1) 新增状态
const [profile, setProfile] = useState(null);

// 2) 新增函数：拉取 profiles
const fetchProfile = async (uid) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('username, avatar_url')
    .eq('id', uid)
    .single();
  if (!error) setProfile(data);
};

// 3) 在 auth session 初始化/变化时调用
useEffect(() => {
  supabase.auth.getSession().then(({ data: { session } }) => {
    const u = session?.user ?? null;
    setUser(u);
    if (u) fetchProfile(u.id);
  });

  const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
    const u = session?.user ?? null;
    setUser(u);
    if (u) fetchProfile(u.id);
    else setProfile(null);
  });

  return () => subscription.unsubscribe();
}, []);

  //删除帖子
    const handleDeletePost = (e, record) => {
    e.stopPropagation(); // 关键！阻止冒泡，否则会跳转到详情页
    
    Modal.confirm({
      title: '确定要删除这条记录吗？',
      icon: <ExclamationCircleOutlined style={{ color: '#FF85A2' }} />,
      content: '删除了就找不回来咯，不再考虑一下吗？🥺',
      okText: '狠心删除',
      okType: 'danger',
      cancelText: '我再想想',
      centered: true, // 居中显示
      onOk: async () => {
        try {
          // 调用 Supabase 删除
          const { error } = await supabase.from('food_records').delete().eq('id', record.id);
          if (error) throw error;
          
          message.success('已删除该记录 👋');
          fetchRecords(); // 删除成功后，刷新列表
        } catch (err) {
          console.error(err);
          message.error('删除失败，可能没有权限');
        }
      }
    });
  };
  const handleInteraction = async (e, recordId, type) => {
    e.stopPropagation();
    if (!user) return setIsAuthModalOpen(true);
    const currentStatus = userInteractions[recordId] || { wanted: false, stepped: false };
    const isActive = type === 'want' ? currentStatus.wanted : currentStatus.stepped;
    const table = type === 'want' ? 'want_to_eat' : 'stepped_on';
    
    // 乐观更新
    const newInteractions = { ...userInteractions };
    newInteractions[recordId] = { ...currentStatus, [type === 'want' ? 'wanted' : 'stepped']: !isActive };
    setUserInteractions(newInteractions);
    setRecords(prev => prev.map(r => {
      if (r.id === recordId) return { ...r, [type === 'want' ? 'want_count' : 'step_count']: r[type === 'want' ? 'want_count' : 'step_count'] + (isActive ? -1 : 1) };
      return r;
    }));

    try {
      if (isActive) await supabase.from(table).delete().match({ user_id: user.id, record_id: recordId });
      else await supabase.from(table).insert({ user_id: user.id, record_id: recordId });
    } catch (err) {
      message.error('哎呀，操作失败');
      fetchRecords();
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    message.success('呼～已安全退出');
    setUser(null);
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px 40px' }}>
      <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '80px' }}>
        <div style={{ fontSize: '26px', fontWeight: '900', color: '#FF85A2', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ background:'#FF85A2', color:'white', padding:'4px 8px', borderRadius:'8px', fontSize:'18px' }}>食</span>
          Foodin
        </div>
        <div>
          {user ? (
            <Dropdown menu={{ items: [{ key: 'logout', label: '退出登录', icon: <LogoutOutlined />, onClick: handleLogout }] }} placement="bottomRight" arrow={{ pointAtCenter: true }}>
             <div style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', background: 'white', padding: '4px 12px 4px 4px', borderRadius: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
  {/* 1. 头像：优先显示 profile 里的 avatar_url */}
  <Avatar 
    src={profile?.avatar_url} 
    icon={<UserOutlined />} 
    style={{ backgroundColor: '#FF85A2', marginRight: '8px' }} 
  />
  
  {/* 2. 昵称：优先显示 profile 里的 username，没有就显示 '未命名' */}
  <span style={{ fontWeight: '500', color: '#333' }}>
    {profile?.username || '未命名'}
  </span>
</div>
            </Dropdown>
          ) : (
            <Button type="primary" shape="round" size="large" onClick={() => setIsAuthModalOpen(true)}>登录 / 注册</Button>
          )}
        </div>
      </nav>

      <div style={{ textAlign: 'center', margin: '60px 0 80px 0' }}>
        <h1 style={{ fontSize: '48px', color: '#4A3B32', margin: '0 0 20px 0', fontWeight: 800 }}>这是一个<span style={{ color: '#FF85A2' }}>美食</span>基地</h1>
        <div style={{ background: 'white', padding: '8px', borderRadius: '16px', boxShadow: '0 10px 40px rgba(255, 133, 162, 0.15)', display: 'inline-flex', alignItems: 'center', width: '100%', maxWidth: '700px', gap: '10px' }}>
          <SearchOutlined style={{ fontSize: '20px', color: '#E0D0C0', marginLeft: '15px' }} />
          <Input placeholder="搜店名..." variant="borderless" style={{ flex: 1, fontSize: '16px' }} onChange={e => setSearchText(e.target.value)} />
          <div style={{ width: '1px', height: '24px', background: '#F0E0D0' }}></div>
          <Select placeholder="评级" variant="borderless" style={{ width: 100 }} allowClear onChange={setFilterRating}>
            {RATINGS.map(r => <Select.Option key={r} value={r}>{r}</Select.Option>)}
          </Select>
          <Button type="primary" size="large" icon={<PlusOutlined />} style={{ borderRadius: '12px', height: '48px', padding: '0 30px' }} onClick={() => user ? setIsUploadModalOpen(true) : setIsAuthModalOpen(true)}>记录</Button>
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
          <StarFilled style={{ color: '#FF85A2' }} />
          <h2 style={{ fontSize: '22px', fontWeight: 'bold', color: '#4A3B32', margin: 0 }}>最新探店</h2>
        </div>
        {records.length === 0 ? (
          <div style={{ background: 'white', borderRadius: '24px', padding: '80px', textAlign: 'center', border: '2px dashed #F0E0D0' }}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span style={{ color: '#9C8C74', fontSize: '16px' }}>还没有记录，快去吃顿好的！</span>} />
            <Button type="dashed" style={{ marginTop: '20px', borderColor: '#FF85A2', color: '#FF85A2' }} onClick={() => user ? setIsUploadModalOpen(true) : setIsAuthModalOpen(true)}>我来发第一篇</Button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
            {records.map(r => {
              const isWanted = userInteractions[r.id]?.wanted;
              const isStepped = userInteractions[r.id]?.stepped;
              const isMyPost = user && user.id === r.user_id;

              return (
                <Card 
                  key={r.id} hoverable 
                  // 👇👇👇 修改点：加了 relative 定位，方便删除按钮定位
                  style={{ borderRadius: '16px', overflow: 'hidden', border: 'none', cursor: 'pointer', position: 'relative' }} 
                  styles={{ body: { padding: '16px' } }}
                  onClick={() => navigate(`/post/${r.id}`)}
                >
                   {isMyPost && (
                    <div 
                      onClick={(e) => handleDeletePost(e, r)}
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        background: 'rgba(255, 255, 255, 0.9)', // 半透明白底
                        borderRadius: '50%',
                        width: '32px',
                        height: '32px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                        color: '#FF4D4F', // 红色图标
                        zIndex: 20, // 确保在最上层
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                      onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'} // 悬停放大效果
                      onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                      title="删除我的这篇记录"
                    >
                      <DeleteOutlined />
                    </div>
                  )}
                  
                  <div style={{ height: '200px', background: '#F5F5F5', overflow: 'hidden', borderRadius: '12px', marginBottom: '12px' }}>
                    {r.image_urls && r.image_urls[0] ? <img src={r.image_urls[0]} alt={r.shop_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ccc' }}>无图</div>}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
                    <h3 style={{ fontWeight: 'bold', fontSize: '18px', margin: 0, flex: 1 }}>{r.shop_name}</h3>
                    <span style={{ background: '#FFF0F5', color: '#FF85A2', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', whiteSpace: 'nowrap', marginLeft: '8px' }}>{r.rating}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '16px', borderTop: '1px solid #f0f0f0', paddingTop: '12px' }}>
                    <div onClick={(e) => handleInteraction(e, r.id, 'want')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', color: isWanted ? '#FF85A2' : '#9C8C74', zIndex: 10 }}>
                      {isWanted ? <LikeFilled /> : <LikeOutlined />} <span style={{ fontSize: '13px' }}>{r.want_count > 0 ? `想吃 ${r.want_count}` : '想吃'}</span>
                    </div>
                    <div onClick={(e) => handleInteraction(e, r.id, 'step')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', color: isStepped ? '#999' : '#9C8C74', zIndex: 10 }}>
                      {isStepped ? <DislikeFilled /> : <DislikeOutlined />} <span style={{ fontSize: '13px' }}>{r.step_count > 0 ? `避雷 ${r.step_count}` : '避雷'}</span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      <AuthModal open={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <UploadModal visible={isUploadModalOpen} onClose={() => setIsUploadModalOpen(false)} user={user} />
    </div>
  );
}
