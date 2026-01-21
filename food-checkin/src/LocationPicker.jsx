import React, { useState, useEffect, useMemo } from 'react';
import { Modal, Button, message, Input, Space, Tooltip, AutoComplete } from 'antd';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import { OpenStreetMapProvider, GeoSearchControl } from 'leaflet-geosearch';
import { GoogleOutlined, EnvironmentOutlined, CheckCircleFilled, QuestionCircleFilled, ExclamationCircleOutlined } from '@ant-design/icons';
import 'leaflet/dist/leaflet.css';
import 'leaflet-geosearch/dist/geosearch.css';
import L from 'leaflet';

// --- 修复 Leaflet 默认图标丢失问题 ---
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

// --- 辅助工具：地址节选 ---
const formatAddress = (fullAddress) => {
  if (!fullAddress) return '';
  const parts = fullAddress.split(',').map(p => p.trim());
  if (parts.length >= 2) {
    return parts[0]; 
  }
  return parts[0];
};

// --- 子组件：Leaflet 内部搜索控件 ---
function SearchField() {
  const map = useMap();
  useEffect(() => {
    const provider = new OpenStreetMapProvider();
    const searchControl = new GeoSearchControl({
      provider: provider,
      style: 'bar',
      showMarker: false, 
      showPopup: false,
      autoClose: true,
      retainZoomLevel: false,
      animateZoom: true,
      keepResult: true,
      searchLabel: '搜地点 (支持英文/拼音)...',
    });
    map.addControl(searchControl);
    return () => map.removeControl(searchControl);
  }, [map]);
  return null;
}

// --- 子组件：地图交互与标记 ---
function LocationMarker({ position, setPosition, setAddress, setIsVerified }) {
  const map = useMap();

  useEffect(() => {
    const handleSearchResult = (e) => {
      const { x, y, label } = e.location;
      const latlng = { lat: y, lng: x };
      setPosition(latlng);
      setAddress(formatAddress(label)); 
      setIsVerified(true);
      map.flyTo(latlng, 15);
    };
    map.on('geosearch/showlocation', handleSearchResult);
    return () => map.off('geosearch/showlocation', handleSearchResult);
  }, [map, setPosition, setAddress]);

  useMapEvents({
    click(e) {
      setPosition(e.latlng);
      setIsVerified(true); 
      fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${e.latlng.lat}&lon=${e.latlng.lon}&accept-language=zh-CN`)
        .then(res => res.json())
        .then(data => {
          if (data && data.display_name) {
            setAddress(formatAddress(data.display_name)); 
          }
        })
        .catch(() => message.error('地址获取失败，您可以手动输入'));
    },
  });

  return position === null ? null : <Marker position={position}></Marker>;
}

// --- 主组件 ---
export default function LocationPicker({ visible, onClose, onConfirm, initialValue }) {
  const [position, setPosition] = useState(null); 
  const [addressInput, setAddressInput] = useState(''); 
  const [isVerified, setIsVerified] = useState(false); 
  const [options, setOptions] = useState([]); 

  const provider = useMemo(() => new OpenStreetMapProvider(), []);

  useEffect(() => {
    if (visible) {
      if (initialValue === '未知定位' || !initialValue) {
        setAddressInput('');
        setIsVerified(false);
      } else {
        setAddressInput(initialValue);
        setIsVerified(false); 
      }
      setOptions([]); 
    }
  }, [visible, initialValue]);

  const handleSearch = async (value) => {
    setAddressInput(value);
    setIsVerified(false); 

    if (!value || value.trim() === '') {
      setOptions([]);
      return;
    }

    try {
      const results = await provider.search({ query: value });
      setOptions(results.map((r, idx) => ({
        value: formatAddress(r.label), 
        label: r.label, 
        key: `${idx}-${r.x}`, 
        original: r 
      })));
    } catch (error) {
      console.error("Geosearch error:", error);
    }
  };

  const handleSelect = (value, option) => {
    setAddressInput(value);
    const { x, y } = option.original;
    const latlng = { lat: y, lng: x };
    setPosition(latlng);
    setIsVerified(true);
  };

  const handleOk = () => {
    if (!addressInput.trim()) {
      return message.warning('请输入或选择一个地址');
    }

    const doSubmit = () => {
      onConfirm(addressInput); 
      onClose();
    };

    if (!isVerified) {
      Modal.confirm({
        title: '提示',
        icon: <ExclamationCircleOutlined style={{ color: '#faad14' }} />,
        content: '小Fu暂时没找到真实地址哦！可以先存一下这个假地址',
        okText: '确认使用',
        cancelText: '我再改改',
        centered: true,
        // 这里的弹窗也需要更高的层级，否则会被 LocationPicker 遮挡
        zIndex: 1060, 
        onOk: doSubmit 
      });
      return;
    }
    doSubmit();
  };

  const openExternalMap = (type) => {
    if (!addressInput) return message.warning('请先输入关键词');
    const query = encodeURIComponent(addressInput);
    let url = '';
    switch (type) {
      case 'google': url = `https://www.google.com/maps/search/?api=1&query=${query}`; break;
      case 'amap': url = `https://www.amap.com/search?query=${query}`; break;
      case 'apple': url = `http://maps.apple.com/?q=${query}`; break;
      default: return;
    }
    window.open(url, '_blank');
  };

  return (
    <Modal
      open={visible}
      title="地址定位助手"
      onCancel={onClose}
      onOk={handleOk}
      width={800}
      styles={{ body: { height: '600px', padding: 0 } }}
      destroyOnClose
      okText={isVerified ? "确认精准定位" : "强制使用当前输入"}
      cancelText="取消"
      forceRender
      // [关键修改] 提高层级，防止被 UploadModal 遮挡
      zIndex={1050} 
    >
      <div style={{ padding: '16px', background: '#fff', borderBottom: '1px solid #f0f0f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        
        <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
          <AutoComplete
            style={{ flex: 1 }}
            options={options}
            onSearch={handleSearch}
            onSelect={handleSelect}
            value={addressInput}
            onChange={(val) => setAddressInput(val)}
            filterOption={false} 
            getPopupContainer={(triggerNode) => triggerNode.parentElement}
            backfill
          >
            <Input 
              placeholder="输入地点，选择推荐项可自动定位..." 
              prefix={<EnvironmentOutlined style={{ color: isVerified ? '#52c41a' : '#faad14' }} />}
              suffix={
                isVerified ? 
                <Tooltip title="地图定位已确认"><CheckCircleFilled style={{ color: '#52c41a' }} /></Tooltip> : 
                <Tooltip title="自定义地址（未定位）"><QuestionCircleFilled style={{ color: '#faad14' }} /></Tooltip>
              }
              size="large"
            />
          </AutoComplete>
          
          <Button type="primary" size="large" onClick={handleOk}>
            确定
          </Button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#666' }}>
          <span>找不到？去这里搜搜，然后把结果粘回来：</span>
          <Button size="small" icon={<GoogleOutlined />} onClick={() => openExternalMap('google')}>Google Map</Button>
          <Button size="small" onClick={() => openExternalMap('amap')}>高德地图</Button>
          <Button size="small" icon={<EnvironmentOutlined />} onClick={() => openExternalMap('apple')}>Apple Map</Button>
        </div>
        
        {!isVerified && addressInput && (
          <div style={{ fontSize: '12px', color: '#faad14', background: '#fffbe6', padding: '4px 8px', borderRadius: '4px' }}>
            ⚠️ 当前为自定义地址，点击确定时会进行二次确认。
          </div>
        )}
      </div>
      
      <MapContainer 
        center={[22.3193, 114.1694]} 
        zoom={13} 
        style={{ height: 'calc(100% - 110px)', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        <SearchField />
        
        <LocationMarker 
          position={position} 
          setPosition={setPosition} 
          setAddress={setAddressInput} 
          setIsVerified={setIsVerified}
        />
      </MapContainer>
    </Modal>
  );
}
