'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

interface Order {
  id: number;
  order_no: string;
  customer_name: string;
  customer_phone: string;
  delivery_method: string;
  delivery_address: string;
  items: { id: number; name: string; price: number; quantity: number }[];
  total_amount: number;
  receipt_url: string;
  status: string;
  created_at: string;
}

interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  image_url: string | null;
  in_stock: boolean;
}

interface Category {
  id: number;
  name: string;
}

export default function SpcyAdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [activeTab, setActiveTab] = useState<'orders' | 'products'>('orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);

  // 分类管理状态
  const [newCatInput, setNewCatInput] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  // 新增商品状态
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newImageFile, setNewImageFile] = useState<File | null>(null);
  const [addingProduct, setAddingProduct] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'spcyadmin888') {
      setIsAuthenticated(true);
    } else {
      alert('密码错误，请重试');
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    fetchOrders();
    fetchProducts();
    fetchCategories();

    const channel = supabase
      .channel('spcy-orders-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'spcy_orders' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated]);

  async function fetchOrders() {
    const { data } = await supabase
      .from('spcy_orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setOrders(data);
  }

  async function fetchProducts() {
    const { data } = await supabase
      .from('spcy_products')
      .select('*')
      .order('id', { ascending: false });
    if (data) setProducts(data);
  }

  async function fetchCategories() {
    const { data } = await supabase
      .from('spcy_categories')
      .select('*')
      .order('id', { ascending: true });
    if (data) {
      setCategories(data);
      // 如果当前未选中分类且有分类数据，默认选中第一个
      if (data.length > 0 && !newCategory) {
        setNewCategory(data[0].name);
      }
    }
  }

  // --- 分类增删改逻辑 ---
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatInput.trim();
    if (!trimmed) return;

    const { error } = await supabase.from('spcy_categories').insert([{ name: trimmed }]);
    if (error) {
      alert('添加失败（可能分类名已存在）: ' + error.message);
      return;
    }
    setNewCatInput('');
    fetchCategories();
  };

  const handleUpdateCategory = async (id: number, oldName: string) => {
    const trimmed = editingCatName.trim();
    if (!trimmed || trimmed === oldName) {
      setEditingCatId(null);
      return;
    }

    const { error } = await supabase
      .from('spcy_categories')
      .update({ name: trimmed })
      .eq('id', id);

    if (error) {
      alert('修改失败: ' + error.message);
      return;
    }

    // 同步更新所有属于旧分类的商品
    await supabase
      .from('spcy_products')
      .update({ category: trimmed })
      .eq('category', oldName);

    if (newCategory === oldName) setNewCategory(trimmed);
    setEditingCatId(null);
    fetchCategories();
    fetchProducts();
  };

  const handleDeleteCategory = async (id: number, name: string) => {
    if (!confirm(`确定要删除分类「${name}」吗？（该分类下的商品不会被删除）`)) return;
    await supabase.from('spcy_categories').delete().eq('id', id);
    fetchCategories();
  };

  // --- 订单与商品操作 ---
  const updateOrderStatus = async (id: number, newStatus: string) => {
    await supabase.from('spcy_orders').update({ status: newStatus }).eq('id', id);
    fetchOrders();
  };

  const toggleProductStock = async (id: number, currentStock: boolean) => {
    await supabase.from('spcy_products').update({ in_stock: !currentStock }).eq('id', id);
    fetchProducts();
  };

  const deleteProduct = async (id: number) => {
    if (!confirm('确定要删除这款商品吗？')) return;
    await supabase.from('spcy_products').delete().eq('id', id);
    fetchProducts();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPrice) return;
    const categoryToSave = newCategory || (categories[0]?.name ?? '默认');
    setAddingProduct(true);

    try {
      let imageUrl = null;
      if (newImageFile) {
        const ext = newImageFile.name.split('.').pop();
        const fileName = `prod_${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from('spcy-uploads')
          .upload(fileName, newImageFile);
        if (uploadError) throw uploadError;
        const { data } = supabase.storage.from('spcy-uploads').getPublicUrl(fileName);
        imageUrl = data.publicUrl;
      }

      await supabase.from('spcy_products').insert([
        {
          name: newName,
          category: categoryToSave,
          price: parseFloat(newPrice),
          image_url: imageUrl,
          in_stock: true,
        },
      ]);

      setNewName('');
      setNewPrice('');
      setNewImageFile(null);
      fetchProducts();
      alert('商品上架成功！');
    } catch (err: any) {
      alert('添加失败: ' + err.message);
    } finally {
      setAddingProduct(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl w-full max-w-sm space-y-4"
        >
          <h1 className="text-xl font-black text-emerald-400 text-center">spcy.em 员工后台</h1>
          <input
            type="password"
            placeholder="请输入员工管理密码"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold py-2.5 rounded-xl text-sm transition"
          >
            解锁进入后台
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-12">
      <header className="bg-zinc-900 border-b border-zinc-800 px-4 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between items-center gap-4">
          <h1 className="text-xl font-black text-emerald-400">spcy.em 后台管理系统</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('orders')}
              className={`px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                activeTab === 'orders'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              订单处理 ({orders.filter((o) => o.status === 'pending').length} 待处理)
            </button>
            <button
              onClick={() => setActiveTab('products')}
              className={`px-4 py-1.5 rounded-lg text-sm font-bold transition ${
                activeTab === 'products'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              商品与分类管理 ({products.length})
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 mt-6">
        {activeTab === 'orders' ? (
          <div className="space-y-4">
            {orders.length === 0 && (
              <p className="text-center text-zinc-500 py-12">暂无顾客订单</p>
            )}
            {orders.map((order) => (
              <div
                key={order.id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col md:flex-row justify-between gap-4"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-emerald-400">{order.order_no}</span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                        order.status === 'pending'
                          ? 'bg-amber-500/20 text-amber-400'
                          : order.status === 'processing'
                          ? 'bg-blue-500/20 text-blue-400'
                          : 'bg-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      {order.status === 'pending'
                        ? '待核对收据'
                        : order.status === 'processing'
                        ? '打包配送中'
                        : '已完成'}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {new Date(order.created_at).toLocaleString()}
                    </span>
                  </div>

                  <div className="text-sm text-zinc-300">
                    <p>
                      顾客：<span className="font-bold text-white">{order.customer_name}</span> ·{' '}
                      <a
                        href={`https://wa.me{order.customer_phone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-400 underline"
                      >
                        {order.customer_phone} (点击联系 WhatsApp)
                      </a>
                    </p>
                    <p className="text-zinc-400 text-xs mt-1">
                      方式：{order.delivery_method} | 地址：{order.delivery_address}
                    </p>
                  </div>

                  <div className="bg-zinc-950 p-3 rounded-xl space-y-1">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-xs">
                        <span>
                          {item.name} × {item.quantity}
                        </span>
                        <span className="text-zinc-400">
                          RM {(item.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                    <div className="border-t border-zinc-800 pt-1.5 mt-1.5 flex justify-between font-bold text-sm text-emerald-400">
                      <span>实付总额</span>
                      <span>RM {Number(order.total_amount).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between items-end gap-3 min-w-[180px]">
                  {order.receipt_url && (
                    <button
                      onClick={() => setPreviewReceipt(order.receipt_url)}
                      className="w-full bg-zinc-800 hover:bg-zinc-700 text-xs font-bold py-2 px-3 rounded-xl text-emerald-400 border border-zinc-700"
                    >
                      查看付款收据截图
                    </button>
                  )}

                  <div className="flex flex-col gap-2 w-full">
                    {order.status === 'pending' && (
                      <button
                        onClick={() => updateOrderStatus(order.id, 'processing')}
                        className="w-full bg-blue-500 hover:bg-blue-400 text-white font-bold py-2 rounded-xl text-xs"
                      >
                        确认收款并接单
                      </button>
                    )}
                    {order.status !== 'completed' && (
                      <button
                        onClick={() => updateOrderStatus(order.id, 'completed')}
                        className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold py-2 rounded-xl text-xs"
                      >
                        标记为已完成
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {/* 分类管理卡片 */}
            <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <h2 className="text-base font-bold text-emerald-400">商品分类管理</h2>
                <form onSubmit={handleAddCategory} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="输入新分类名称..."
                    value={newCatInput}
                    onChange={(e) => setNewCatInput(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-sm outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold px-4 py-1.5 rounded-xl text-xs whitespace-nowrap"
                  >
                    + 新增分类
                  </button>
                </form>
              </div>

              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-xl flex items-center gap-2 text-sm"
                  >
                    {editingCatId === cat.id ? (
                      <>
                        <input
                          type="text"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          className="bg-zinc-900 border border-emerald-500 rounded px-2 py-0.5 text-xs w-28 outline-none"
                        />
                        <button
                          onClick={() => handleUpdateCategory(cat.id, cat.name)}
                          className="text-xs text-emerald-400 font-bold"
                        >
                          保存
                        </button>
                        <button
                          onClick={() => setEditingCatId(null)}
                          className="text-xs text-zinc-500"
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="font-medium">{cat.name}</span>
                        <button
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                          }}
                          className="text-xs text-zinc-400 hover:text-emerald-400 ml-1"
                        >
                          改名
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat.id, cat.name)}
                          className="text-xs text-zinc-500 hover:text-red-400"
                        >
                          ×
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 添加新商品表单 */}
            <form
              onSubmit={handleAddProduct}
              className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1">商品名称 / 口味</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="例如：SP2S Pod - Lychee Ice"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">分类</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">价格 (RM)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="35.00"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">商品图片 (可选)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setNewImageFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-zinc-400"
                />
              </div>
              <button
                type="submit"
                disabled={addingProduct}
                className="sm:col-span-5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold py-2.5 rounded-xl text-sm"
              >
                {addingProduct ? '正在上架...' : '+ 添加新商品'}
              </button>
            </form>

            {/* 商品列表 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {products.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl flex justify-between items-center"
                >
                  <div>
                    <span className="text-[11px] text-emerald-400">{prod.category}</span>
                    <h3 className="font-bold text-sm">{prod.name}</h3>
                    <p className="text-sm text-zinc-400 mt-0.5">RM {Number(prod.price).toFixed(2)}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      onClick={() => toggleProductStock(prod.id, prod.in_stock)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg ${
                        prod.in_stock
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {prod.in_stock ? '有货 (点击售罄)' : '已售罄 (点击补货)'}
                    </button>
                    <button
                      onClick={() => deleteProduct(prod.id)}
                      className="text-xs text-zinc-500 hover:text-red-400 text-right"
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {previewReceipt && (
        <div
          onClick={() => setPreviewReceipt(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full bg-zinc-900 p-3 rounded-2xl space-y-3">
            <img src={previewReceipt} alt="Receipt" className="w-full rounded-xl max-h-[75vh] object-contain" />
            <button
              onClick={() => setPreviewReceipt(null)}
              className="w-full bg-zinc-800 py-2 rounded-xl text-sm font-bold"
            >
              关闭预览
            </button>
          </div>
        </div>
      )}
    </div>
  );
}