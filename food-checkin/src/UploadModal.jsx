import React, { useState, useEffect, useRef } from 'react';
import { Modal, Upload, message, Button, Input, Rate, InputNumber, Divider, AutoComplete, Spin } from 'antd';
import { PlusOutlined, MinusCircleOutlined, CameraOutlined, EnvironmentFilled } from '@ant-design/icons';
import { supabase } from './supabaseClient';
import LocationPicker from './LocationPicker';

const debounce = (func, delay) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => func(...args), delay);
  };
};

export default function UploadModal({ visible, onClose, user }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showMap, setShowMap] = useState(false);
  
  const [options, setOptions] = useState([]);
  const [searching, setSearching] = useState(false);

  // 核心状态：是否是验证过的精准地址
  const [isAddressVerified, setIsAddressVerified] = useState(false);
  
  const INITIAL_DATA = { 
    rating: '', 
    shop_name: '', 
    address: '', 
    address_display: '', 
    price_min: '', 
    price_max: '', 
    menu_items: [{ name: '', price: '', rating: 5, comment: '' }], 
    images: [] 
  };
  
  const [formData, setFormData] = useState(INITIAL_DATA);
  const [fileList, setFileList] = useState([]);

  useEffect(() => {
    if (!visible) {
      const timer = setTimeout(() => {
        setStep(1);
        setFormData(INITIAL_DATA);
        setFileList([]);
        setOptions([]);
        setIsAddressVerified(false); // 重置验证状态
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  // 1. 搜索店名逻辑
  const handleSearch = async (value) => {
    if (!value) {
      setOptions([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(value)}&accept-language=zh-CN&limit=5`);
      const data = await res.json();
      
      const searchOptions = data.map(item => ({
        value: item.name || value, 
        label: (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 'bold' }}>{item.name}</span>
            <span style={{ fontSize: '12px', color: '#999' }}>{item.display_name}</span>
          </div>
        ),
        // 附带完整数据
        fullAddress: item.display_name, 
        shortAddress: item.address?.city || item.address?.town || item.address?.district || '地球'
      }));
      setOptions(searchOptions);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  const debouncedSearch = useRef(debounce(handleSearch, 500)).current;

  // 2. 选中联想词：同步所有信息，标记为已验证
  const handleSelect = (value, option) => {
    setFormData(prev => ({
      ...prev,
      shop_name: value,
      address: option.fullAddress,      // 自动填详细地址
      address_display: option.shortAddress // 自动填定位城市
    }));
    setIsAddressVerified(true); // ✅ 设为已验证
  };

  // 3. 店名手动输入：只改店名，不改地址，不影响验证状态
  const handleShopNameChange = (value) => {
    setFormData(prev => ({ ...prev, shop_name: value }));
    debouncedSearch(value);
  };

  // 4. 地址手动输入：标记为未验证
  const handleAddressChange = (e) => {
    setFormData(prev => ({ ...prev, address: e.target.value }));
    setIsAddressVerified(false); // ❌ 只要手改了地址，就算未验证
  };

  const updateMenuItem = (index, field, value) => {
    const newItems = [...formData.menu_items];
    newItems[index][field] = value;
    setFormData({ ...formData, menu_items: newItems });
  };
  const addMenuItem = () => setFormData({ ...formData, menu_items: [...formData.menu_items, { name: '', price: '', rating: 5, comment: '' }] });
  const removeMenuItem = (idx) => setFormData({ ...formData, menu_items: formData.menu_items.filter((_, i) => i !== idx) });

  const handleUploadToStorage = async ({ file, onSuccess, onError }) => {
    try {
      const fileName = `${user.id}/${Date.now()}_${Math.random()}.${file.name.split('.').pop()}`;
      const { error } = await supabase.storage.from('food-images').upload(fileName, file);
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from('food-images').getPublicUrl(fileName);
      file.url = publicUrl;
      onSuccess(null, file);
    } catch (e) { onError(e); message.error('图片上传失败'); }
  };

  // --- 提交前置检查流程 ---
  const handleFinalSubmit = async () => {
    if (!formData.shop_name) return message.warning('店名是必填的！');
    
    // 检查是否验证
    if (formData.address && !isAddressVerified) {
      Modal.confirm({
        title: '地址确认',
        content: '可能没有找到真实地址，请见谅，确定要保存吗？',
        okText: '确定保存',
        cancelText: '我再改改',
        onOk: () => checkImagesAndSubmit(), // 用户坚持保存，继续下一步
      });
    } else {
      checkImagesAndSubmit(); // 已验证，直接下一步
    }
  };

  // 检查图片并提交
  const checkImagesAndSubmit = async () => {
    const finalImages = fileList.map(f => f.url || f.response?.url).filter(Boolean);
    if (finalImages.length === 0) {
      Modal.confirm({
        title: '真的不留下一张照片吗？',
        content: '不然我们怎么知道好不好吃 🥺',
        okText: '好的我去传',
        cancelText: '不管了直接发',
        onCancel: () => submitData(finalImages),
        onOk: () => {}
      });
      return;
    }
    await submitData(finalImages);
  };

  const submitData = async (imageUrls) => {
    setLoading(true);
    try {
      const { data: record, error: recordError } = await supabase.from('food_records').insert([{
        user_id: user.id,
        shop_name: formData.shop_name,
        rating: formData.rating,
        address: formData.address,
        price_min: formData.price_min,
        price_max: formData.price_max,
        image_urls: imageUrls
      }]).select().single();

      if (recordError) throw recordError;

      const validMenuItems = formData.menu_items.filter(m => m.name.trim() !== '').map(m => ({
        record_id: record.id, name: m.name, price: m.price, rating: m.rating, comment: m.comment
      }));

      if (validMenuItems.length > 0) {
        const { error: menuError } = await supabase.from('menu_items').insert(validMenuItems);
        if (menuError) throw menuError;
      }

      message.success('发布成功！');
      onClose();
    } catch (error) {
      console.error(error);
      message.error('发布失败: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const stepRatingContent = (
    <div style={{ textAlign: 'center', padding: '40px 20px' }}>
      <h2 style={{ marginBottom: '30px', color: '#4A3B32' }}>请留下你的评级</h2>
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {['夯', '顶级', '人上人', 'NPC', '拉完了'].map(r => (
          <Button 
            key={r} size="large"
            type={formData.rating === r ? 'primary' : 'default'}
            onClick={() => { setFormData({...formData, rating: r}); setStep(2); }}
            style={{ borderRadius: '12px', height: '50px', fontSize: '16px' }}
          >
            {r}
          </Button>
        ))}
      </div>
    </div>
  );

  const stepDetailsContent = (
    <div style={{ padding: '10px' }}>
      <h3 style={{ marginBottom: '16px' }}>🏠 店铺信息</h3>
      
      {/* 1. 店名 (AutoComplete) */}
      <div style={{ marginBottom: '12px' }}>
        <AutoComplete
            options={options}
            onSelect={handleSelect}
            onSearch={handleShopNameChange}
            value={formData.shop_name}
            onChange={handleShopNameChange}
            style={{ width: '100%' }}
            popupMatchSelectWidth={300}
            notFoundContent={searching ? <Spin size="small" /> : null}
        >
            <Input size="large" placeholder="店名 (输入后自动联想地址)" />
        </AutoComplete>
      </div>

      {/* 2. 地址输入框 + 定位胶囊 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
        <Input 
          placeholder="详细地址 (支持手动输入)" 
          value={formData.address} 
          onChange={handleAddressChange} // 手动输入会触发“未验证”状态
          style={{ flex: 1 }} 
        />
        
        {/* 定位胶囊 */}
        <div 
          onClick={() => setShowMap(true)}
          style={{ 
            cursor: 'pointer', 
            background: isAddressVerified ? '#FFF0F5' : '#F0F0F0', // 验证过显示粉色背景
            padding: '4px 12px', 
            borderRadius: '20px', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '6px',
            color: formData.address_display ? '#FF85A2' : '#999',
            fontSize: '13px',
            maxWidth: '150px',
            border: isAddressVerified ? '1px solid #FF85A2' : '1px solid #ccc',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            flexShrink: 0,
            height: '32px'
          }}
          title="点击打开地图重新定位"
        >
          <EnvironmentFilled />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {formData.address_display || '选择定位'}
          </span>
        </div>
      </div>
      
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: 20 }}>
        <span>💰 人均:</span>
        <InputNumber placeholder="最少" value={formData.price_min} onChange={v => setFormData({...formData, price_min: v})} />
        <span>-</span>
        <InputNumber placeholder="最多" value={formData.price_max} onChange={v => setFormData({...formData, price_max: v})} />
      </div>

      <Divider>🍽️ 推荐菜品</Divider>
      
      {formData.menu_items.map((item, index) => (
        <div key={index} style={{ background: '#FAFAFA', padding: '12px', borderRadius: '8px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <Input placeholder="菜名" value={item.name} onChange={e => updateMenuItem(index, 'name', e.target.value)} style={{ flex: 2 }} />
            <InputNumber placeholder="价格" value={item.price} onChange={v => updateMenuItem(index, 'price', v)} style={{ flex: 1 }} />
            {formData.menu_items.length > 1 && (
              <Button danger icon={<MinusCircleOutlined />} onClick={() => removeMenuItem(index)} />
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <Rate style={{ fontSize: 14 }} value={item.rating} onChange={v => updateMenuItem(index, 'rating', v)} />
            <Input placeholder="一句话评价" value={item.comment} onChange={e => updateMenuItem(index, 'comment', e.target.value)} style={{ flex: 1 }} />
          </div>
        </div>
      ))}
      <Button type="dashed" block icon={<PlusOutlined />} onClick={addMenuItem} style={{ marginBottom: 20 }}>添加一道菜</Button>

      <Button type="primary" block size="large" onClick={() => setStep(3)}>下一步：上传照片</Button>
    </div>
  );

  const stepPhotosContent = (
    <div style={{ textAlign: 'center', padding: '20px' }}>
      <h3>📸 上传照片</h3>
      <p style={{ color: '#999', marginBottom: '20px' }}>无图无真相，允许多选哦</p>
      <Upload
        customRequest={handleUploadToStorage}
        listType="picture-card"
        fileList={fileList}
        onChange={({ fileList }) => setFileList(fileList)}
        multiple
      >
        <div><CameraOutlined style={{ fontSize: 24 }} /><div style={{ marginTop: 8 }}>上传</div></div>
      </Upload>
      <div style={{ marginTop: '30px', display: 'flex', gap: '10px' }}>
        <Button onClick={() => setStep(2)} style={{ flex: 1 }}>上一步</Button>
        <Button type="primary" onClick={handleFinalSubmit} loading={loading} style={{ flex: 2 }} size="large">发布测评 🚀</Button>
      </div>
    </div>
  );

  return (
    <>
      <Modal 
        open={visible} 
        footer={null} 
        onCancel={onClose}
        width={600}
        title={step === 1 ? "开启新测评" : step === 2 ? "完善细节" : "上传凭证"}
        maskClosable={false}
      >
        {step === 1 && stepRatingContent}
        {step === 2 && stepDetailsContent}
        {step === 3 && stepPhotosContent}
      </Modal>

      <LocationPicker 
        visible={showMap} 
        onClose={() => setShowMap(false)} 
        initialValue={formData.address}
        onConfirm={(fullAddr, shortAddr) => {
          // 地图选点返回：标记为已验证
          setFormData({
            ...formData, 
            address: fullAddr,
            address_display: shortAddr || fullAddr
          });
          setIsAddressVerified(true); // ✅ 地图选的也是验证通过
        }} 
      />
    </>
  );
}
