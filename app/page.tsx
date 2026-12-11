'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  image_url: string | null;
  in_stock: boolean;
}

interface CartItem extends Product {
  quantity: number;
}

export default function SpcyStorePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [dbCategories, setDbCategories] = useState<string[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  // 结账表单状态
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState('Delivery (Grab / Lalamove)');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderSuccessNo, setOrderSuccessNo] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  async function fetchProducts() {
    const { data } = await supabase
      .from('spcy_products')
      .select('*')
      .order('id', { ascending: true });
    if (data) setProducts(data);
  }

  async function fetchCategories() {
    const { data } = await supabase
      .from('spcy_categories')
      .select('name')
      .order('id', { ascending: true });
    if (data && data.length > 0) {
      setDbCategories(data.map((c) => c.name));
    }
  }

  const categories = [
    'All',
    ...(dbCategories.length > 0
      ? dbCategories
      : Array.from(new Set(products.map((p) => p.category)))),
  ];

  const filteredProducts =
    selectedCategory === 'All'
      ? products
      : products.filter((p) => p.category === selectedCategory);

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateQty = (id: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return alert('购物车为空');
    if (!customerName.trim() || !customerPhone.trim()) return alert('请填写姓名和联系电话');
    if (!receiptFile) return alert('请上传 DuitNow / 银行转账收据截图');

    setSubmitting(true);
    try {
      const fileExt = receiptFile.name.split('.').pop();
      const fileName = `receipt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('spcy-uploads')
        .upload(fileName, receiptFile);

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('spcy-uploads')
        .getPublicUrl(fileName);

      const orderNo = `SPCY-${Math.floor(100000 + Math.random() * 900000)}`;

      const { error: insertError } = await supabase.from('spcy_orders').insert([
        {
          order_no: orderNo,
          customer_name: customerName,
          customer_phone: customerPhone,
          delivery_method: deliveryMethod,
          delivery_address: deliveryAddress || 'Self Pickup',
          items: cart.map((c) => ({
            id: c.id,
            name: c.name,
            price: c.price,
            quantity: c.quantity,
          })),
          total_amount: totalAmount,
          receipt_url: publicUrlData.publicUrl,
          status: 'pending',
        },
      ]);

      if (insertError) throw insertError;

      setOrderSuccessNo(orderNo);
      setCart([]);
      setReceiptFile(null);
      setIsCheckoutOpen(false);
    } catch (err: any) {
      alert('提交失败，请重试: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#071122] via-[#0b1930] to-[#060e1c] text-slate-100 pb-24">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-30 bg-[#071122]/90 backdrop-blur-md border-b border-sky-900/40 px-4 py-3.5">
        <div className="max-w-5xl mx-auto flex justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpeg"
              alt="spcy.em Logo"
              className="h-10 w-auto max-w-[120px] rounded-lg object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-wider text-white">
                spcy<span className="text-sky-400">.em</span>
              </h1>
              <p className="text-[11px] text-slate-400">18+ Only · Fast Delivery & Self Pickup</p>
            </div>
          </div>
          <button
            onClick={() => setIsCheckoutOpen(true)}
            className="bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold px-4 py-2 rounded-full text-sm transition shadow-lg shadow-sky-500/20 flex items-center gap-2 whitespace-nowrap"
          >
            <span>购物车 ({totalCount})</span>
            <span>RM {totalAmount.toFixed(2)}</span>
          </button>
        </div>
      </header>

      {/* 下单成功提示横幅 */}
      {orderSuccessNo && (
        <div className="max-w-5xl mx-auto mt-4 px-4">
          <div className="bg-sky-950/80 border border-sky-400/60 text-sky-100 p-4 rounded-xl flex justify-between items-center shadow-lg shadow-sky-950/50">
            <div>
              <p className="font-bold text-base">订单已提交成功！单号：{orderSuccessNo}</p>
              <p className="text-sm text-sky-300/80 mt-1">
                我们已收到您的付款收据，员工正在核对并为您安排发货。
              </p>
            </div>
            <button
              onClick={() => setOrderSuccessNo(null)}
              className="text-sm underline text-sky-400"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* 分类筛选 */}
      <div className="max-w-5xl mx-auto px-4 mt-6 flex gap-2 overflow-x-auto pb-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition ${
              selectedCategory === cat
                ? 'bg-sky-400 text-slate-950 font-bold shadow-md shadow-sky-500/25'
                : 'bg-[#0e1e38]/80 text-slate-300 border border-sky-900/40 hover:border-sky-500/50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 商品列表 */}
      <main className="max-w-5xl mx-auto px-4 mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
        {filteredProducts.length === 0 ? (
          <div className="col-span-full text-center text-slate-400 py-12 text-sm">
            该分类下暂无商品
          </div>
        ) : (
          filteredProducts.map((product) => (
            <div
              key={product.id}
              className="bg-[#0d1c33]/90 border border-sky-900/40 hover:border-sky-400/50 rounded-2xl overflow-hidden flex flex-col justify-between transition shadow-lg shadow-black/30"
            >
              <div>
                <div className="aspect-square bg-[#122645] relative flex items-center justify-center overflow-hidden">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-sky-400/50 text-xs font-bold tracking-widest">SPCY.EM</span>
                  )}
                  {!product.in_stock && (
                    <div className="absolute inset-0 bg-[#050b14]/80 flex items-center justify-center">
                      <span className="bg-rose-500 text-white text-xs font-bold px-2.5 py-1 rounded">
                        SOLD OUT
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <span className="text-[11px] text-sky-400 uppercase tracking-wider font-semibold">
                    {product.category}
                  </span>
                  <h2 className="font-semibold text-sm text-white mt-0.5 line-clamp-2">{product.name}</h2>
                </div>
              </div>

              <div className="p-3 pt-0 flex items-center justify-between">
                <span className="font-bold text-sky-300">RM {Number(product.price).toFixed(2)}</span>
                <button
                  disabled={!product.in_stock}
                  onClick={() => addToCart(product)}
                  className="bg-sky-500/20 border border-sky-400/40 hover:bg-sky-400 hover:text-slate-950 disabled:opacity-40 text-sky-300 text-xs font-bold px-3 py-1.5 rounded-lg transition"
                >
                  + 加入
                </button>
              </div>
            </div>
          ))
        )}
      </main>

      {/* 结账与收据上传弹窗 */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-[#0b182e] border border-sky-800/50 w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-y-auto p-5">
            <div className="flex justify-between items-center border-b border-sky-900/50 pb-3">
              <h3 className="text-lg font-bold text-sky-400">确认订单与付款</h3>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                className="text-slate-400 hover:text-white text-xl"
              >
                ✕
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-center text-slate-400 py-10">购物车还是空的，先去挑选商品吧！</p>
            ) : (
              <form onSubmit={handleSubmitOrder} className="mt-4 space-y-4">
                {/* 购物车商品明细 */}
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between items-center bg-[#071122] border border-sky-900/30 p-2.5 rounded-xl text-sm"
                    >
                      <div className="flex-1 pr-2">
                        <p className="font-medium text-white line-clamp-1">{item.name}</p>
                        <p className="text-xs text-sky-400">
                          RM {(item.price * item.quantity).toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, -1)}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-center font-bold"
                        >
                          -
                        </button>
                        <span className="w-5 text-center text-xs">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-center font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-center bg-sky-950/60 border border-sky-500/40 p-3 rounded-xl">
                  <span className="text-sm text-slate-300">应付总额 (Total)</span>
                  <span className="text-xl font-black text-sky-400">
                    RM {totalAmount.toFixed(2)}
                  </span>
                </div>

                {/* 收款二维码与银行信息 */}
                <div className="bg-[#071122] border border-sky-900/40 p-4 rounded-xl text-center space-y-2">
                  <p className="text-sm font-bold text-sky-400">
                    请使用 DuitNow QR 或银行转账付款
                  </p>
                  <div className="w-44 h-44 mx-auto bg-white rounded-xl p-2 flex items-center justify-center">
                    <img
                      src="/qr.jpeg"
                      alt="DuitNow QR"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                  <div className="text-xs text-slate-400 space-y-0.5 pt-1">
                    <p>Bank: <span className="text-white font-medium">RYT BANK</span></p>
                    <p>Acc No: <span className="text-white font-medium">8461941349</span></p>
                    <p>Name: <span className="text-white font-medium">NG WEI HAN</span></p>
                  </div>
                </div>

                {/* 顾客信息填写 */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">收货人姓名 *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="例如：Alex"
                      className="w-full bg-[#071122] border border-sky-900/50 rounded-xl px-3 py-2 text-sm focus:border-sky-400 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">WhatsApp 联系电话 *</label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="例如：012-3456789"
                      className="w-full bg-[#071122] border border-sky-900/50 rounded-xl px-3 py-2 text-sm focus:border-sky-400 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">取货/配送方式 *</label>
                    <select
                      value={deliveryMethod}
                      onChange={(e) => setDeliveryMethod(e.target.value)}
                      className="w-full bg-[#071122] border border-sky-900/50 rounded-xl px-3 py-2 text-sm focus:border-sky-400 outline-none"
                    >
                      <option value="Delivery (Grab / Lalamove)">同城配送 (Grab / Lalamove)</option>
                      <option value="Postage (J&T / PosLaju)">邮寄快递 (Postage)</option>
                      <option value="Self Pickup">到店自取 (Self Pickup)</option>
                    </select>
                  </div>

                  {deliveryMethod !== 'Self Pickup' && (
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">详细收货地址 *</label>
                      <textarea
                        required
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="请输入完整配送地址"
                        className="w-full bg-[#071122] border border-sky-900/50 rounded-xl px-3 py-2 text-sm focus:border-sky-400 outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs text-sky-400 font-bold mb-1">
                      上传转账收据截图 (Receipt) *
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      required
                      onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-sky-400 file:text-slate-950 hover:file:bg-sky-300"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-black py-3 rounded-xl text-sm transition shadow-lg shadow-sky-500/20"
                >
                  {submitting ? '正在上传收据并提交...' : '提交订单 (Submit Order)'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}