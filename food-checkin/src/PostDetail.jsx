import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from './supabaseClient';
import { Button, message, Input, List, Avatar, Carousel, Image, Tag, Modal } from 'antd';
import { 
  ArrowLeftOutlined, UserOutlined, DeleteOutlined, EnvironmentFilled, 
  MessageOutlined, CrownFilled
} from '@ant-design/icons';
import dayjs from 'dayjs';

// ✅ 1. 请确保这里是你 Supabase Storage 里的 Bucket 名字
const BUCKET_NAME = 'food-images'; 

export default function PostDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [user, setUser] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user ?? null));
    fetchPostDetails();
  }, [id]);

  const fetchPostDetails = async () => {
    const { data: record, error } = await supabase
      .from('food_records')
      .select('*, want_to_eat(count), stepped_on(count)')
      .eq('id', id)
      .single();

    if (error) {
      console.error(error);
      message.error('哎呀，帖子找不到了 (T_T)');
      navigate('/');
      return;
    }
    
    // 调试：看看数据库里存的原始 paths 是什么
    console.log("原始图片数据:", record.images);
    
    setPost(record);

    const { data: menu } = await supabase.from('menu_items').select('*').eq('record_id', id);
    setMenuItems(menu || []);
    fetchComments();
  };

  const fetchComments = async () => {
    const { data } = await supabase
      .from('comments')
      .select('*, profiles:user_id(username, avatar_url)')
      .eq('record_id', id)
      .order('created_at', { ascending: false });
    
    setComments(data || []);
  };

  const handleSubmitComment = async () => {
    if (!user) return message.warning('请先登录再碎碎念哦 🐾');
    if (!newComment.trim()) return message.warning('写点什么再发嘛 (｡•́︿•̀｡)');

    const { data: profile } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .single();

    const { error } = await supabase.from('comments').insert({
      record_id: id,
      user_id: user.id,
      content: newComment,
      user_nickname: profile?.username || '神秘路人'
    });

    if (error) message.error('发布失败了，稍后再试吧 QAQ');
    else {
      message.success('发射成功！biu~ 🚀');
      setNewComment('');
      fetchComments();
    };
  };

  // 只有发布者可以删除
  const handleDeletePost = async () => {
    if (!user || user.id !== post.user_id) {
        return message.error('这不是你的帖子，不能删除哦！');
    }

    Modal.confirm({
      title: '真的要删除吗？QAQ',
      icon: <DeleteOutlined style={{ color: '#FF85A2' }} />,
      content: '删除了就找不回来咯...',
      okText: '狠心删除',
      okType: 'danger',
      cancelText: '再留一会',
      centered: true,
      onOk: async () => {
        const { error } = await supabase.from('food_records').delete().eq('id', id);
        if (error) message.error('删除失败了...');
        else {
          message.success('已删除，拜拜~ 👋');
          navigate('/');
        }
      }
    });
  };

  const openMap = () => {
    if (!post.address) return;
    const query = encodeURIComponent(post.address);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank');
  };

  const renderPrice = () => {
    if (post.price_min && post.price_max) return `$${post.price_min} - $${post.price_max}`;
    if (post.avg_price) return `~$${post.avg_price}`;
    return '未填';
  };

  // ✅ 2. 核心函数：把“路径”变成“链接”
  const getImageUrl = (pathOrUrl) => {
    if (!pathOrUrl) return '';
    // 如果已经是 http 开头，说明存的就是完整链接，直接用
    if (pathOrUrl.startsWith('http')) return pathOrUrl;
    
    // 否则，去 Storage Bucket 里获取公开链接
    const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(pathOrUrl);
    return data.publicUrl;
  };

  // 准备图片数据
  const rawImages = (post?.images && Array.isArray(post.images) && post.images.length > 0) 
    ? post.images 
    : [];
  
  // ✅ 3. 转换成最终可显示的 URL 数组
  const displayImages = rawImages.map(getImageUrl);

  // 占位图逻辑
  if (displayImages.length === 0) {
     displayImages.push('https://placehold.co/600x400/FFC0CB/ffffff?text=No+Food+Image+QAQ');
  }

  if (!post) return <div style={{ padding: 40, textAlign: 'center', color: '#FF85A2' }}>加载中... 🍩</div>;

  const isOwner = user && post && user.id === post.user_id;

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto', fontFamily: '"Comic Sans MS", "Chalkboard SE", sans-serif' }}>
      <Button 
        type="text"
        icon={<ArrowLeftOutlined />} 
        onClick={() => navigate('/')}
        style={{ marginBottom: '16px', color: '#666', fontWeight: 'bold' }}
      >
        回首页
      </Button>

      <div style={{ 
        background: '#fff', padding: '24px', borderRadius: '24px', 
        boxShadow: '0 8px 24px rgba(255,133,162,0.15)', border: '2px solid #FFF0F5'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 12 }}>
          <h1 style={{ margin: 0, color: '#333', fontSize: '24px' }}>{post.shop_name}</h1>
          {isOwner && (
            <Button type="text" danger icon={<DeleteOutlined />} onClick={handleDeletePost} />
          )}
        </div>
        
        <div 
          onClick={openMap}
          style={{ 
            color: '#FF85A2', cursor: 'pointer', display: 'flex', alignItems: 'center',
            fontSize: '14px', background: '#FFF0F5', padding: '6px 12px', borderRadius: '20px',
            width: 'fit-content', marginBottom: '16px'
          }}
        >
          <EnvironmentFilled style={{ marginRight: 6 }} />
          {post.address || '神秘角落'} (点我去地图 🗺️)
        </div>

        <div style={{ marginBottom: '24px', display: 'flex', gap: '12px' }}>
          <Tag color="#FF85A2" style={{ borderRadius: '12px', padding: '4px 10px', border: 'none' }}>
            ✨ 评价：{post.rating}
          </Tag>
          <Tag color="#87d068" style={{ borderRadius: '12px', padding: '4px 10px', border: 'none' }}>
            💰 人均：{renderPrice()}
          </Tag>
        </div>

        {/* ✅ 图片轮播区域 */}
        <div style={{ 
          borderRadius: '20px', 
          overflow: 'hidden', 
          marginBottom: '32px', 
          border: '4px solid #fff', 
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          background: '#f0f0f0' 
        }}>
            <Carousel autoplay effect="scrollx" autoplaySpeed={3000}>
              {displayImages.map((imgUrl, i) => (
                <div key={i}>
                  <Image 
                    src={imgUrl} // 这里已经是转换好的完整链接了
                    style={{ width: '100%', height: '320px', objectFit: 'cover' }}
                    // 只有真图片才允许放大
                    preview={!imgUrl.includes('placehold.co') && { src: imgUrl }} 
                  />
                </div>
              ))}
            </Carousel>
        </div>

        <h3 style={{ color: '#FF85A2', marginBottom: '16px' }}>🍽️ 必吃菜单</h3>
        
        <List
          itemLayout="horizontal"
          dataSource={menuItems}
          split={false} 
          renderItem={item => (
            <List.Item style={{ padding: '0 0 16px 0' }}>
              <div style={{ 
                width: '100%',
                background: item.is_recommended ? '#FFF9FB' : '#FAFAFA', 
                borderRadius: '16px',
                border: item.is_recommended ? '2px solid #FFC0CB' : '1px solid #F0F0F0',
                padding: '16px',
                transition: 'all 0.3s',
                display: 'flex',
                flexDirection: 'column',
                position: 'relative'
              }}>
                {item.is_recommended && (
                   <div style={{ 
                     position: 'absolute', right: 12, top: 12, 
                     color: '#FF85A2', fontSize: '20px' 
                   }}>
                     <CrownFilled />
                   </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '8px' }}>
                  <div style={{ fontSize: '17px', fontWeight: 'bold', color: '#444' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#FF85A2', marginRight: item.is_recommended ? '30px' : '0' }}>
                    ${item.price}
                  </div>
                </div>

                {item.comment && (
                  <div style={{ position: 'relative', marginTop: '4px', marginLeft: '10px' }}>
                    <div style={{
                        width: 0, height: 0,
                        borderLeft: '8px solid transparent',
                        borderRight: '8px solid transparent',
                        borderBottom: '8px solid #FFF', 
                        position: 'absolute', top: -6, left: 16,
                        filter: 'drop-shadow(0 -1px 1px rgba(0,0,0,0.05))'
                    }}></div>
                    
                    <div style={{ 
                      fontSize: '14px', 
                      color: '#666',
                      background: '#fff',
                      padding: '8px 16px',
                      borderRadius: '12px',
                      display: 'inline-block',
                      fontStyle: 'italic',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                      border: '1px solid #fcfcfc'
                    }}>
                      <span style={{ color: '#FF85A2', fontWeight: 'bold', marginRight: 4 }}>“</span>
                      {item.comment}
                      <span style={{ color: '#FF85A2', fontWeight: 'bold', marginLeft: 4 }}>”</span>
                    </div>
                  </div>
                )}
              </div>
            </List.Item>
          )}
        />

        <div style={{ marginTop: '40px' }}>
          <h3 style={{ color: '#FF85A2', marginBottom: '16px', display: 'flex', alignItems: 'center' }}>
            <MessageOutlined style={{ marginRight: 8 }} /> 
            大家怎么说 ({comments.length})
          </h3>
          
          <div style={{ 
            display: 'flex', gap: '12px', marginBottom: '32px', 
            background: '#F9F9F9', padding: '16px', borderRadius: '16px' 
          }}>
            <Input.TextArea 
              rows={2} 
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              placeholder="快来分享你的探店心得吧... (✪ω✪)"
              style={{ borderRadius: '12px', border: '1px solid #eee', resize: 'none' }}
            />
            <Button 
              type="primary" 
              onClick={handleSubmitComment}
              style={{ 
                height: 'auto', background: '#FF85A2', border: 'none', 
                borderRadius: '12px', fontWeight: 'bold', boxShadow: '0 4px 10px rgba(255,133,162,0.3)'
              }}
            >
              发射
            </Button>
          </div>

          <List
            itemLayout="horizontal"
            dataSource={comments}
            split={false} 
            renderItem={item => (
              <List.Item style={{ padding: '0 0 16px 0' }}>
                <div style={{ 
                  display: 'flex', width: '100%', gap: '12px',
                  background: '#fff', borderBottom: '1px dashed #f0f0f0', paddingBottom: '16px'
                }}>
                  {item.profiles?.avatar_url ? (
                    <Avatar src={item.profiles.avatar_url} size={40} style={{ border: '2px solid #FFF0F5' }} />
                  ) : (
                    <Avatar icon={<UserOutlined />} size={40} style={{ background: '#FFC0CB' }} />
                  )}
                  
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 'bold', color: '#555' }}>
                        {item.profiles?.username || item.user_nickname || '匿名小可爱'}
                      </span>
                      <span style={{ color: '#ccc', fontSize: '11px' }}>
                        {dayjs(item.created_at).format('MM-DD HH:mm')}
                      </span>
                    </div>
                    <div style={{ color: '#666', lineHeight: '1.6', fontSize: '14px' }}>
                      {item.content}
                    </div>
                  </div>
                </div>
              </List.Item>
            )}
          />
        </div>
      </div>
    </div>
  );
}
