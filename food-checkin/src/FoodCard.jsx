// 👈 必须有
import { Card, message } from 'antd'; 

// ...其余代码

import { useState } from 'react';
import { supabase } from './supabaseClient';

// 接收父组件传来的 user 和 打开登录框的方法
const FoodCard = ({ data, currentUser, onInteractionAttempt }) => {
  const [likes, setLikes] = useState(data.want_to_eat_count || 0);

  const handleLike = async () => {
    // 1. 核心判断：如果没用户，直接触发打开登录框
    if (!currentUser) {
      onInteractionAttempt(); 
      return;
    }

    // 2. 如果有用户，正常执行点赞逻辑
    setLikes(likes + 1);
    await supabase
      .from('food_records')
      .update({ want_to_eat_count: likes + 1 })
      .eq('id', data.id);
    message.success('已加入想吃清单！');
  };

  return (
    <Card 
      cover={
        data.image_urls && data.image_urls[0] ? 
        <img alt="food" src={data.image_urls[0]} className="h-48 object-cover w-full"/> : 
        <div className="h-48 bg-gray-200 flex items-center justify-center">无图</div>
      }
      actions={[
        <span onClick={handleLike} className="hover:text-red-500 transition-colors">
          🤤 想吃 {likes}
        </span>,
        <span>👎 踩 {data.step_on_count}</span>,
        <span>💬 留言</span>
      ]}
    >
      <Card.Meta 
        title={
          <div className="flex justify-between">
            <span>{data.shop_name}</span>
            <span className="text-sm px-2 py-0.5 bg-yellow-100 rounded text-yellow-700">
              {data.rating}
            </span>
          </div>
        } 
        description={`📍 ${data.address || '暂无地址'} | 💰 ¥${data.price_min || 0} - ¥${data.price_max || 0}`} 
      />
    </Card>
  );
};

export default FoodCard;
