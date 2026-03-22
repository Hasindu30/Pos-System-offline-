import React, { useState, useEffect } from 'react';
import Login from './Login';
import logo from './assets/logo.png';

function App() {
  const [user, setUser] = useState(null);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [stats, setStats] = useState({ 
    totalRevenue: 0, 
    totalOrders: 0, 
    todayRevenue: 0, 
    todayOrders: 0, 
    newProductsToday: 0, 
    totalProducts: 0,
    salesTrend: []
  });
  const [transactions, setTransactions] = useState([]);
  const [currentView, setCurrentView] = useState('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showEditProduct, setShowEditProduct] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: '', price: '', stock: '' });
  const [editProduct, setEditProduct] = useState(null);
  const [settings, setSettings] = useState({ bill_name: 'NextGen POS', bill_logo: '', phone: '', address: '' });
  const [settingsForm, setSettingsForm] = useState({ bill_name: 'NextGen POS', bill_logo: '', phone: '', address: '' });
  const [credentialsForm, setCredentialsForm] = useState({ currentPassword: '', newUsername: '', newPassword: '', confirmPassword: '' });
  const [credMsg, setCredMsg] = useState({ text: '', ok: true });
  // Two separate stable forms for username/password change
  const [unForm, setUnForm] = useState({ currentUsername: '', currentPassword: '', newUsername: '' });
  const [unMsg, setUnMsg] = useState({ text: '', ok: true });
  const [pwForm, setPwForm] = useState({ currentUsername: '', currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState({ text: '', ok: true });

  // Auto-dismiss helpers — message clears itself after 5 seconds
  const showUnMsg = (msg) => { setUnMsg(msg); setTimeout(() => setUnMsg({ text: '', ok: true }), 5000); };
  const showPwMsg = (msg) => { setPwMsg(msg); setTimeout(() => setPwMsg({ text: '', ok: true }), 5000); };

  const [customItem, setCustomItem] = useState({ name: '', price: '' });
  const [currentReceipt, setCurrentReceipt] = useState(null);

  const loadData = async (initForms = false) => {
    try {
      const [productList, currentStats, transList, settingsData] = await Promise.all([
        window.electronAPI.getProducts(),
        window.electronAPI.getStats(),
        window.electronAPI.getTransactions(),
        window.electronAPI.getSettings()
      ]);
      setProducts(productList);
      setStats(currentStats);
      setTransactions(transList);
      if (settingsData) {
        setSettings(settingsData);
        // Only populate the editable form on first load, NOT on every auto-refresh
        // This prevents the bug where typing gets wiped every 10 seconds
        if (initForms) setSettingsForm(settingsData);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    }
  };

  useEffect(() => {
    if (user) {
      loadData(true); // Pass true to init the settings form on login
      const interval = setInterval(() => loadData(false), 10000); // Auto-refresh, don't reset form
      return () => clearInterval(interval);
    }
  }, [user]);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const addToCart = (product) => {
    if (product.stock <= 0) {
      alert('Product out of stock!');
      return;
    }
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          alert('Cannot exceed available stock');
          return prev;
        }
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateCartQuantity = (id, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQty = item.quantity + delta;
        if (item.isCustom) {
          if (newQty > 0) return { ...item, quantity: newQty };
        } else {
          const product = products.find(p => p.id === id);
          if (newQty > 0 && product && newQty <= product.stock) return { ...item, quantity: newQty };
        }
      }
      return item;
    }));
  };

  const handleAddCustom = (e) => {
    e.preventDefault();
    if (!customItem.name || !customItem.price) return;
    setCart(prev => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name: customItem.name,
        price: parseFloat(customItem.price),
        stock: Infinity,
        isCustom: true,
        quantity: 1
      }
    ]);
    setCustomItem({ name: '', price: '' });
  };

  const removeFromCart = (id) => setCart(prev => prev.filter(item => item.id !== id));
  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    try {
      const result = await window.electronAPI.completeSale({ items: cart, totalAmount: cartTotal });
      if (result.success) {
        setCurrentReceipt({
          transactionId: result.transactionId,
          date: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
          items: [...cart],
          total: cartTotal
        });
        setCart([]);
        await loadData();
      }
    } catch (error) {
      alert('Failed to complete sale');
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      await window.electronAPI.addProduct({
        name: newProduct.name,
        price: parseFloat(newProduct.price),
        stock: parseInt(newProduct.stock)
      });
      setShowAddProduct(false);
      setNewProduct({ name: '', price: '', stock: '' });
      await loadData();
    } catch (error) {
      alert('Failed to add product');
    }
  };

  const handleUpdateProduct = async (e) => {
    e.preventDefault();
    try {
      await window.electronAPI.updateProduct(editProduct);
      setShowEditProduct(false);
      setEditProduct(null);
      await loadData(); // Ensure fresh data
    } catch (error) {
      alert('Failed to update product');
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    try {
      await window.electronAPI.deleteProduct(id);
      loadData();
    } catch (error) {
      alert('Failed to delete product. It may be linked to existing sales.');
    }
  };

  if (!user) return <Login onLogin={(userData) => setUser(userData)} />;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: '#f8fafc' }}>
      {/* Sidebar */}
      <aside style={{ width: '260px', background: '#1e293b', color: 'white', display: 'flex', flexDirection: 'column', padding: '24px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '40px', padding: '0 8px' }}>
          <img src={settings.bill_logo || logo} alt="Logo" style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }} />
          <span style={{ fontSize: '20px', fontWeight: '700' }}>{settings.bill_name || 'NextGen POS'}</span>
        </div>

        <nav style={{ flex: 1 }}>
          <NavItem active={currentView === 'dashboard'} onClick={() => setCurrentView('dashboard')} label="Dashboard" icon="📊" />
          <NavItem active={currentView === 'pos'} onClick={() => setCurrentView('pos')} label="Process Bill" icon="💳" />
          <NavItem active={currentView === 'history'} onClick={() => setCurrentView('history')} label="History" icon="📜" />
          <NavItem active={currentView === 'inventory'} onClick={() => setCurrentView('inventory')} label="Products" icon="📦" />
          <NavItem active={currentView === 'settings'} onClick={() => setCurrentView('settings')} label="Settings" icon="⚙️" />
        </nav>

        <div style={{ padding: '16px', background: 'rgba(255,255,255,0.05)', borderRadius: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
            <div style={{ width: '36px', height: '36px', background: 'var(--primary)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{user.username[0].toUpperCase()}</div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: '600' }}>{user.username}</div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>{user.role}</div>
            </div>
          </div>
          <button onClick={() => setUser(null)} className="btn-text-danger" style={{ width: '100%' }}>Sign Out</button>
        </div>
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <header style={{ padding: '20px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'white', borderBottom: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <h2 style={{ fontSize: '22px', fontWeight: '700' }}>
              {currentView === 'dashboard' ? 'Insights' : 
               currentView === 'pos' ? 'Quick Billing Terminal' : 
               currentView === 'history' ? 'Transaction History' :
               currentView === 'settings' ? 'Store Settings' :
               'Products Management'}
            </h2>
            {(currentView === 'pos' || currentView === 'inventory') && (
              <div style={{ position: 'relative' }}>
                <input 
                  type="text" 
                  placeholder="Search products..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ padding: '8px 16px 8px 36px', borderRadius: '10px', border: '1px solid #e2e8f0', width: '300px', outline: 'none', fontSize: '14px' }}
                />
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>🔍</span>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '16px' }}>
            <MetricCard label="Today (Rs.)" value={`Rs. ${(stats?.todayRevenue || 0).toLocaleString()}`} color="#4f46e5" />
            <MetricCard label="Today Sales" value={(stats?.todayOrders || 0).toString()} color="#0ea5e9" />
            <button onClick={() => setShowAddProduct(true)} className="btn-primary">+ Add Product</button>
          </div>
        </header>

        <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
          {currentView === 'dashboard' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
              {/* Top Row: Quick Stats */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px' }}>
                <AnalyticsCard title="Today's Revenue" value={`Rs. ${(stats?.todayRevenue || 0).toLocaleString()}`} subtitle={`${stats?.todayOrders || 0} Orders today`} icon="💰" color="#4f46e5" />
                <AnalyticsCard title="New Products" value={stats?.newProductsToday || 0} subtitle="Added in the last 24h" icon="✨" color="#0ea5e9" />
                <AnalyticsCard title="Total Inventory" value={stats?.totalProducts || 0} subtitle="Active products in stock" icon="📦" color="#8b5cf6" />
                <AnalyticsCard title="Total Revenue" value={`Rs. ${(stats?.totalRevenue || 0).toLocaleString()}`} subtitle="Lifetime earnings" icon="📈" color="#10b981" />
              </div>

              {/* Middle Row: Chart & Activity */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>
                <div style={{ background: 'white', padding: '32px', borderRadius: '24px', boxShadow: 'var(--shadow)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                    <div>
                      <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#1e293b' }}>Weekly Sales Trend</h3>
                      <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>Revenue over the last 7 days</p>
                    </div>
                    <div style={{ padding: '6px 12px', background: '#f1f5f9', borderRadius: '8px', fontSize: '12px', color: '#475569', fontWeight: '600' }}>Last 7 Days</div>
                  </div>
                  <SalesChart data={stats?.salesTrend || []} />
                </div>

                <div style={{ background: 'white', padding: '32px', borderRadius: '24px', boxShadow: 'var(--shadow)' }}>
                  <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#1e293b', marginBottom: '24px' }}>Business Health</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <HealthItem label="Sales Performance" value="12%" trend="up" />
                    <HealthItem label="Inventory Level" value="Healthy" trend="stable" />
                    <HealthItem label="Customer Growth" value="8%" trend="up" />
                    <div style={{ marginTop: '12px', padding: '16px', background: '#f8fafc', borderRadius: '16px' }}>
                      <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>Active Transactions</div>
                      <div style={{ fontSize: '20px', fontWeight: '800', color: '#4f46e5' }}>{stats?.totalOrders || 0}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : currentView === 'pos' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '24px', height: '100%' }}>
              <section style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {/* Custom Item Quick Add */}
                <form onSubmit={handleAddCustom} style={{ display: 'flex', gap: '12px', background: 'white', padding: '16px', borderRadius: '16px', boxShadow: 'var(--shadow)' }}>
                  <input required type="text" placeholder="Custom Item Name" value={customItem.name} onChange={e => setCustomItem({...customItem, name: e.target.value})} style={{ flex: 2, padding: '10px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                  <input required type="number" step="0.01" placeholder="Price (Rs.)" value={customItem.price} onChange={e => setCustomItem({...customItem, price: e.target.value})} style={{ flex: 1, padding: '10px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                  <button type="submit" className="btn-primary">+ Add to Bill</button>
                </form>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '16px', overflowY: 'auto' }}>
                  {filteredProducts.map(product => (
                    <div key={product.id} className="product-card" style={{
                      background: 'white', padding: '16px', borderRadius: '16px', boxShadow: 'var(--shadow)', cursor: product.stock > 0 ? 'pointer' : 'not-allowed', opacity: product.stock > 0 ? 1 : 0.6, position: 'relative'
                    }} onClick={() => addToCart(product)}>
                      <div style={{ height: '80px', background: '#f1f5f9', borderRadius: '12px', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>📦</div>
                      <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '4px' }}>{product.name}</h3>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: 'var(--primary)', fontWeight: '700', fontSize: '15px' }}>Rs. {product.price.toLocaleString()}</span>
                        <span style={{ fontSize: '10px', color: product.stock < 10 ? 'var(--danger)' : 'var(--text-muted)' }}>{product.stock} left</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              <CartSidebar cart={cart} updateCartQuantity={updateCartQuantity} removeFromCart={removeFromCart} cartTotal={cartTotal} onCheckout={handleCheckout} />
            </div>
          ) : currentView === 'history' ? (
            <div style={{ background: 'white', borderRadius: '24px', padding: '32px', boxShadow: 'var(--shadow)', minHeight: '80%' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {transactions.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '60px', color: '#64748b' }}>
                    <div style={{ fontSize: '48px', marginBottom: '16px' }}>📝</div>
                    <p>No transactions found yet. Start making sales in the POS!</p>
                  </div>
                ) : (
                  transactions.map((trans) => (
                    <div key={trans.id} style={{ 
                      padding: '20px', 
                      borderRadius: '16px', 
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#4f46e5' }}>TRANSACTION #{trans.id}</div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {new Date(trans.created_at.includes('T') ? trans.created_at : trans.created_at.replace(' ', 'T') + 'Z').toLocaleString('en-US', {
                              dateStyle: 'medium',
                              timeStyle: 'short'
                            })}
                          </div>
                        </div>
                        <div style={{ fontSize: '18px', fontWeight: '800', color: '#1e293b' }}>Rs. {trans.total_amount.toLocaleString()}</div>
                      </div>
                      
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '12px', background: 'white', padding: '12px', borderRadius: '12px' }}>
                        {trans.items?.map((item, idx) => (
                          <React.Fragment key={idx}>
                            <div style={{ fontSize: '13px', color: '#444' }}>{item.product_name}</div>
                            <div style={{ fontSize: '13px', color: '#64748b' }}>x {item.quantity}</div>
                            <div style={{ fontSize: '13px', fontWeight: '600' }}>Rs. {(item.price * item.quantity).toLocaleString()}</div>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : currentView === 'inventory' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', height: '100%' }}>
              <div style={{ background: 'white', borderRadius: '20px', padding: '24px', boxShadow: 'var(--shadow)', flex: 1, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ textAlign: 'left', background: '#f8fafc' }}>
                    <th style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>Product Name</th>
                    <th style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>Price (Rs.)</th>
                    <th style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>Stock Level</th>
                    <th style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>Status</th>
                    <th style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map(p => (
                    <tr key={p.id}>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>{p.name}</td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>Rs. {p.price.toLocaleString()}</td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>{p.stock}</td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
                        <span style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '11px', background: p.stock > 10 ? '#dcfce7' : '#fee2e2', color: p.stock > 10 ? '#166534' : '#991b1b' }}>
                          {p.stock > 10 ? 'In Stock' : p.stock > 0 ? 'Low Stock' : 'Out of Stock'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
                        <button onClick={() => { setEditProduct(p); setShowEditProduct(true); }} className="btn-icon-soft" style={{ display: 'inline-flex', marginRight: '8px' }}>✏️</button>
                        <button onClick={() => handleDeleteProduct(p.id)} className="btn-text-danger" style={{ display: 'inline-flex' }}>🗑️</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          ) : currentView === 'settings' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '620px', margin: '0 auto' }}>

              {/* --- Bill & Store Settings --- */}
              <div style={{ background: 'white', borderRadius: '20px', padding: '28px 32px', boxShadow: 'var(--shadow)' }}>
                <h3 style={{ fontSize: '17px', fontWeight: '700', marginBottom: '6px', color: '#1e293b' }}>🏪 Bill & Store Configuration</h3>
                <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '24px' }}>These details appear on every printed receipt.</p>
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const result = await window.electronAPI.updateSettings(settingsForm);
                    if (result.success) {
                      setSettings({ ...settingsForm });
                      alert('✅ Store settings saved!');
                    } else {
                      alert('Failed: ' + result.error);
                    }
                  } catch (err) {
                    alert('Error saving settings');
                  }
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Store / Bill Name</label>
                      <input
                        required
                        type="text"
                        value={settingsForm.bill_name}
                        onChange={e => setSettingsForm(prev => ({ ...prev, bill_name: e.target.value }))}
                        placeholder="e.g. My Shop"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Contact Number</label>
                      <input
                        type="text"
                        value={settingsForm.phone}
                        onChange={e => setSettingsForm(prev => ({ ...prev, phone: e.target.value }))}
                        placeholder="07X XXX XXXX"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Address</label>
                      <textarea
                        rows="3"
                        value={settingsForm.address}
                        onChange={e => setSettingsForm(prev => ({ ...prev, address: e.target.value }))}
                        placeholder="123 Main Street, City"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none', resize: 'vertical' }}
                      />
                    </div>
                    <button type="submit" className="btn-primary" style={{ padding: '13px', fontSize: '15px', fontWeight: '600' }}>Save Store Settings</button>
                  </div>
                </form>
              </div>

              {/* --- Change Username --- */}
              <div style={{ background: 'white', borderRadius: '20px', padding: '28px 32px', boxShadow: 'var(--shadow)' }}>
                <h3 style={{ fontSize: '17px', fontWeight: '700', marginBottom: '6px', color: '#1e293b' }}>👤 Change Username</h3>
                <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '20px' }}>Verify your credentials, then enter the new username.</p>
                {unMsg.text && (
                  <div style={{ padding: '11px 14px', borderRadius: '10px', marginBottom: '16px', background: unMsg.ok ? '#dcfce7' : '#fee2e2', color: unMsg.ok ? '#166534' : '#991b1b', fontSize: '13px', fontWeight: '500' }}>
                    {unMsg.ok ? '✅ ' : '❌ '}{unMsg.text}
                  </div>
                )}
                <form autoComplete="off" onSubmit={async (e) => {
                  e.preventDefault();
                  setUnMsg({ text: '', ok: true });
                  const newUn = (unForm.newUsername || '').trim();
                  if (!newUn) { setUnMsg({ text: 'New username cannot be empty.', ok: false }); return; }
                  try {
                    const result = await window.electronAPI.updateCredentials({
                      username: (unForm.currentUsername || '').trim(),
                      currentPassword: unForm.currentPassword,
                      newUsername: newUn,
                      newPassword: null
                    });
                    if (result.success) {
                      setUser(prev => ({ ...prev, username: result.newUsername }));
                      setUnMsg({ text: 'Username changed to: ' + result.newUsername, ok: true });
                      setUnForm({ currentUsername: '', currentPassword: '', newUsername: '' });
                    } else {
                      setUnMsg({ text: result.message, ok: false });
                    }
                  } catch (err) {
                    setUnMsg({ text: 'Error: ' + (err.message || 'Unknown error'), ok: false });
                  }
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Current Username</label>
                      <input autoComplete="off" required type="text" value={unForm.currentUsername || ''}
                        onChange={e => setUnForm(f => ({ ...f, currentUsername: e.target.value }))}
                        placeholder="Type your current username"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Current Password</label>
                      <input autoComplete="new-password" required type="password" value={unForm.currentPassword || ''}
                        onChange={e => setUnForm(f => ({ ...f, currentPassword: e.target.value }))}
                        placeholder="Type your current password"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>New Username</label>
                      <input autoComplete="off" required type="text" value={unForm.newUsername || ''}
                        onChange={e => setUnForm(f => ({ ...f, newUsername: e.target.value }))}
                        placeholder="Type new username"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <button type="submit" className="btn-primary" style={{ padding: '12px', fontSize: '14px', fontWeight: '600', marginTop: '4px' }}>Change Username</button>
                  </div>
                </form>
              </div>

              {/* --- Change Password --- */}
              <div style={{ background: 'white', borderRadius: '20px', padding: '28px 32px', boxShadow: 'var(--shadow)' }}>
                <h3 style={{ fontSize: '17px', fontWeight: '700', marginBottom: '6px', color: '#1e293b' }}>🔑 Change Password</h3>
                <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '20px' }}>Verify your credentials, then enter the new password.</p>
                {pwMsg.text && (
                  <div style={{ padding: '11px 14px', borderRadius: '10px', marginBottom: '16px', background: pwMsg.ok ? '#dcfce7' : '#fee2e2', color: pwMsg.ok ? '#166534' : '#991b1b', fontSize: '13px', fontWeight: '500' }}>
                    {pwMsg.ok ? '✅ ' : '❌ '}{pwMsg.text}
                  </div>
                )}
                <form autoComplete="off" onSubmit={async (e) => {
                  e.preventDefault();
                  setPwMsg({ text: '', ok: true });
                  const newPw = (pwForm.newPassword || '').trim();
                  if (!newPw) { setPwMsg({ text: 'New password cannot be empty.', ok: false }); return; }
                  try {
                    const result = await window.electronAPI.updateCredentials({
                      username: (pwForm.currentUsername || '').trim(),
                      currentPassword: pwForm.currentPassword,
                      newUsername: null,
                      newPassword: newPw
                    });
                    if (result.success) {
                      setPwMsg({ text: 'Password updated successfully!', ok: true });
                      setPwForm({ currentUsername: '', currentPassword: '', newPassword: '' });
                    } else {
                      setPwMsg({ text: result.message, ok: false });
                    }
                  } catch (err) {
                    setPwMsg({ text: 'Error: ' + (err.message || 'Unknown error'), ok: false });
                  }
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Current Username</label>
                      <input autoComplete="off" required type="text" value={pwForm.currentUsername || ''}
                        onChange={e => setPwForm(f => ({ ...f, currentUsername: e.target.value }))}
                        placeholder="Type your current username"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>Current Password</label>
                      <input autoComplete="new-password" required type="password" value={pwForm.currentPassword || ''}
                        onChange={e => setPwForm(f => ({ ...f, currentPassword: e.target.value }))}
                        placeholder="Type your current password"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#475569' }}>New Password</label>
                      <input autoComplete="new-password" required type="password" value={pwForm.newPassword || ''}
                        onChange={e => setPwForm(f => ({ ...f, newPassword: e.target.value }))}
                        placeholder="Type new password"
                        style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <button type="submit" className="btn-primary" style={{ padding: '12px', fontSize: '14px', fontWeight: '600', marginTop: '4px' }}>Change Password</button>
                  </div>
                </form>
              </div>

            </div>
          ) : null}
        </div>
      </main>

      {/* Add Product Modal */}
      {showAddProduct && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', padding: '32px', borderRadius: '24px', width: '440px', boxShadow: 'var(--shadow-lg)' }}>
            <h2 style={{ marginBottom: '24px', fontSize: '22px' }}>New Product</h2>
            <form onSubmit={handleAddProduct}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: '500' }}>Product Name</label>
                <input required style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }} value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} placeholder="Ex: Ceylon Tea" autoFocus />
              </div>
              <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: '500' }}>Price (Rs.)</label>
                  <input required type="number" step="1" style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }} value={newProduct.price} onChange={e => setNewProduct({...newProduct, price: e.target.value})} placeholder="0" />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: '500' }}>Stock</label>
                  <input required type="number" style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }} value={newProduct.stock} onChange={e => setNewProduct({...newProduct, stock: e.target.value})} placeholder="0" />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="button" onClick={() => setShowAddProduct(false)} className="btn-secondary" style={{ flex: 1 }}>Cancel</button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>Add Product</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {showEditProduct && editProduct && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', padding: '32px', borderRadius: '24px', width: '440px', boxShadow: 'var(--shadow-lg)' }}>
            <h2 style={{ marginBottom: '24px', fontSize: '22px' }}>Edit Product</h2>
            <form onSubmit={handleUpdateProduct}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: '500' }}>Product Name</label>
                <input required style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }} value={editProduct.name} onChange={e => setEditProduct({...editProduct, name: e.target.value})} placeholder="Ex: Ceylon Tea" />
              </div>
              <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: '500' }}>Price (Rs.)</label>
                  <input required type="number" step="1" style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }} value={editProduct.price} onChange={e => setEditProduct({...editProduct, price: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: '500' }}>Stock</label>
                  <input required type="number" style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }} value={editProduct.stock} onChange={e => setEditProduct({...editProduct, stock: parseInt(e.target.value) || 0})} placeholder="0" />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="button" onClick={() => { setShowEditProduct(false); setEditProduct(null); }} className="btn-secondary" style={{ flex: 1 }}>Cancel</button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>Update Product</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {currentReceipt && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div className="receipt-modal" style={{ background: 'white', borderRadius: '12px', width: '360px', boxShadow: '0 20px 50px rgba(0,0,0,0.25)', overflow: 'hidden', fontFamily: "'Courier New', Courier, monospace", color: '#000' }}>

            {/* Store Header */}
            <div style={{ padding: '24px 28px 16px', textAlign: 'center', borderBottom: '1px dashed #000' }}>
              <div style={{ fontSize: '20px', fontWeight: '900', letterSpacing: '2px', textTransform: 'uppercase' }}>{settings.bill_name || 'NextGen POS'}</div>
              {settings.address && <div style={{ fontSize: '12px', color: '#333', marginTop: '6px', lineHeight: '1.6' }}>{settings.address}</div>}
              {settings.phone && <div style={{ fontSize: '12px', color: '#333', marginTop: '2px' }}>Tel: {settings.phone}</div>}
            </div>

            {/* Receipt # and Date */}
            <div style={{ padding: '10px 28px', display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#444', borderBottom: '1px dashed #000' }}>
              <span>Receipt #{currentReceipt.transactionId}</span>
              <span>{currentReceipt.date}</span>
            </div>

            {/* Items Header */}
            <div style={{ padding: '10px 28px 0', display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '1px' }}>
              <span>Item</span><span>Amount</span>
            </div>

            {/* Items */}
            <div style={{ padding: '8px 28px', maxHeight: '280px', overflowY: 'auto', borderBottom: '1px dashed #000' }}>
              {currentReceipt.items.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '6px 0', borderBottom: idx < currentReceipt.items.length - 1 ? '1px dotted #ccc' : 'none' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: '600' }}>{item.name}</div>
                    <div style={{ fontSize: '11px', color: '#555' }}>{item.quantity} x Rs. {item.price.toLocaleString()}</div>
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: '700', whiteSpace: 'nowrap', marginLeft: '12px' }}>Rs. {(item.price * item.quantity).toLocaleString()}</div>
                </div>
              ))}
            </div>

            {/* Total */}
            <div style={{ padding: '14px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px dashed #000' }}>
              <span style={{ fontSize: '15px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '2px' }}>TOTAL</span>
              <span style={{ fontSize: '18px', fontWeight: '900' }}>Rs. {currentReceipt.total.toLocaleString()}</span>
            </div>

            {/* Footer */}
            <div style={{ textAlign: 'center', padding: '12px 28px', fontSize: '11px', color: '#555' }}>
              *** Thank You! Visit Again ***
            </div>

            {/* Actions */}
            <div className="receipt-actions" style={{ display: 'flex', gap: '12px', padding: '0 28px 24px' }}>
              <button type="button" onClick={() => window.print()} className="btn-secondary" style={{ flex: 1 }}>🖨️ Print</button>
              <button type="button" onClick={() => setCurrentReceipt(null)} className="btn-primary" style={{ flex: 1 }}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CartSidebar({ cart, updateCartQuantity, removeFromCart, cartTotal, onCheckout }) {
  return (
    <aside style={{ background: 'white', borderRadius: '24px', boxShadow: 'var(--shadow-lg)', display: 'flex', flexDirection: 'column', padding: '24px' }}>
      <h2 style={{ fontSize: '18px', fontWeight: '600', marginBottom: '20px' }}>Cart ({cart.length})</h2>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {cart.map(item => (
          <div key={item.id} style={{ display: 'flex', gap: '12px', padding: '12px 0', borderBottom: '1px solid #f1f5f9' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '14px', fontWeight: '600' }}>{item.name}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Rs. {item.price.toLocaleString()}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button onClick={() => updateCartQuantity(item.id, -1)} className="btn-icon-soft" style={{ width: '28px', height: '28px' }}>-</button>
              <span style={{ fontSize: '14px', fontWeight: '600', minWidth: '20px', textAlign: 'center' }}>{item.quantity}</span>
              <button onClick={() => updateCartQuantity(item.id, 1)} className="btn-icon-soft" style={{ width: '28px', height: '28px' }}>+</button>
            </div>
            <button onClick={() => removeFromCart(item.id)} className="btn-text-danger">✕</button>
          </div>
        ))}
      </div>
      <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '20px', fontWeight: '700', marginBottom: '20px' }}>
          <span>Total</span>
          <span style={{ color: 'var(--primary)' }}>Rs. {cartTotal.toLocaleString()}</span>
        </div>
        <button onClick={onCheckout} disabled={cart.length === 0} className="btn-primary" style={{ width: '100%', padding: '16px', fontSize: '16px', borderRadius: '12px' }}>Checkout</button>
      </div>
    </aside>
  );
}

function NavItem({ label, icon, active, onClick }) {
  return (
    <div onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '12px', marginBottom: '4px', cursor: 'pointer', background: active ? 'var(--primary)' : 'transparent', color: active ? 'white' : '#94a3b8', fontWeight: active ? '600' : '500' }}>
      <span style={{ fontSize: '18px' }}>{icon}</span>
      <span>{label}</span>
    </div>
  );
}

function MetricCard({ label, value, color }) {
  return (
    <div style={{ background: '#f1f5f9', padding: '10px 16px', borderRadius: '12px', minWidth: '130px' }}>
      <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: '16px', fontWeight: '700', color }}>{value}</div>
    </div>
  );
}

function AnalyticsCard({ title, value, subtitle, icon, color }) {
  return (
    <div style={{ background: 'white', padding: '24px', borderRadius: '20px', boxShadow: 'var(--shadow)', display: 'flex', alignItems: 'center', gap: '20px' }}>
      <div style={{ width: '60px', height: '60px', background: `${color}15`, color: color, borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px' }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: '14px', color: '#64748b', fontWeight: '500', marginBottom: '4px' }}>{title}</div>
        <div style={{ fontSize: '24px', fontWeight: '800', color: '#0f172a' }}>{value}</div>
        <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>{subtitle}</div>
      </div>
    </div>
  );
}

function SalesChart({ data }) {
  if (!data || data.length === 0) return <div style={{ height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>No data available</div>;

  const maxVal = Math.max(...data.map(d => d.amount), 100);
  const chartHeight = 200;
  const chartWidth = 500;
  const barWidth = 40;
  const spacing = 30;

  return (
    <div style={{ position: 'relative', height: '240px', width: '100%' }}>
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight + 40}`} style={{ width: '100%', height: '100%' }}>
        {data.map((d, i) => {
          const h = (d.amount / maxVal) * chartHeight;
          const x = i * (barWidth + spacing) + 40;
          return (
            <g key={d.date}>
              <rect 
                x={x} 
                y={chartHeight - h} 
                width={barWidth} 
                height={h} 
                rx="6" 
                fill="url(#barGradient)"
                style={{ transition: 'all 0.3s ease' }}
              />
              <text x={x + barWidth/2} y={chartHeight + 25} fontSize="10" textAnchor="middle" fill="#94a3b8">
                {new Date(d.date).toLocaleDateString(undefined, { weekday: 'short' })}
              </text>
            </g>
          );
        })}
        <defs>
          <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#818cf8" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

function HealthItem({ label, value, trend }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ fontSize: '14px', color: '#475569' }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '14px', fontWeight: '700', color: '#1e293b' }}>{value}</span>
        <span style={{ fontSize: '12px', padding: '2px 6px', borderRadius: '4px', background: trend === 'up' ? '#dcfce7' : '#f1f5f9', color: trend === 'up' ? '#166534' : '#64748b' }}>
          {trend === 'up' ? '↑' : '−'}
        </span>
      </div>
    </div>
  );
}

export default App;
