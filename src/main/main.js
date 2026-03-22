const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const isDev = process.env.NODE_ENV === 'development';
const { initDatabase } = require('./database');

let mainWindow;
let db;

async function setupDatabase() {
  try {
    db = await initDatabase();
    console.log('Database initialized successfully');
    
    ipcMain.handle('get-products', async () => {
      console.log('IPC: Fetching products...');
      return await db.select('*').from('products').orderByRaw('datetime(created_at) desc');
    });

    ipcMain.handle('add-product', async (event, product) => {
      console.log('IPC: Adding product:', product);
      try {
        const timestamp = new Date().toISOString();
        const result = await db('products').insert({
          name: product.name,
          price: product.price,
          stock: product.stock,
          created_at: timestamp,
          updated_at: timestamp
        });
        return result;
      } catch (error) {
        console.error('IPC: Error adding product:', error);
        throw error;
      }
    });

    ipcMain.handle('update-product', async (event, { id, name, price, stock }) => {
      console.log('IPC: Updating product:', id);
      try {
        const result = await db('products')
          .where('id', id)
          .update({
            name,
            price,
            stock,
            updated_at: new Date().toISOString()
          });
        return result;
      } catch (error) {
        console.error('IPC: Error updating product:', error);
        throw error;
      }
    });

    ipcMain.handle('delete-product', async (event, id) => {
      console.log('IPC: Deleting product:', id);
      try {
        const result = await db('products').where('id', id).del();
        return result;
      } catch (error) {
        console.error('IPC: Error deleting product:', error);
        throw error;
      }
    });

    ipcMain.handle('complete-sale', async (event, { items, totalAmount }) => {
      console.log('IPC: Completing sale...', { itemsCount: items.length, totalAmount });
      try {
        const timestamp = new Date().toISOString();
        const result = await db.transaction(async (trx) => {
          const [transactionId] = await trx('transactions').insert({
            total_amount: totalAmount,
            created_at: timestamp
          });

          for (const item of items) {
            await trx('transaction_items').insert({
              transaction_id: transactionId,
              product_id: item.isCustom ? null : item.id,
              product_name: item.name,
              quantity: item.quantity,
              price: item.price
            });

            if (!item.isCustom) {
              await trx('products')
                .where('id', item.id)
                .decrement('stock', item.quantity);
            }
          }
          return { success: true, transactionId };
        });
        console.log('IPC: Sale completed successfully with ID:', result.transactionId);
        return result;
      } catch (error) {
        console.error('IPC: Sale failed:', error);
        throw error;
      }
    });

    ipcMain.handle('get-transactions', async () => {
      console.log('IPC: Fetching transactions...');
      try {
        const transactions = await db.select('*').from('transactions').orderByRaw('datetime(created_at) desc').limit(100);
        
        // For each transaction, fetch its items
        const enrichedTransactions = await Promise.all(transactions.map(async (t) => {
          const items = await db('transaction_items')
            .where('transaction_id', t.id)
            .select('*');
          return { ...t, items };
        }));
        
        return enrichedTransactions;
      } catch (error) {
        console.error('IPC: Error fetching transactions:', error);
        throw error;
      }
    });

    ipcMain.handle('get-stats', async () => {
      try {
        const now = new Date();
        // Correct boundary for "Today" in local time but querying UTC DB
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        
        // Total stats
        const revenue = await db('transactions').sum('total_amount as total');
        const count = await db('transactions').count('id as count');
        
        // Today's stats
        const todayRevenue = await db('transactions')
          .whereRaw("datetime(created_at) >= datetime(?)", [startOfToday])
          .sum('total_amount as total');
          
        const todayCount = await db('transactions')
          .whereRaw("datetime(created_at) >= datetime(?)", [startOfToday])
          .count('id as count');

        const newProductsToday = await db('products')
          .whereRaw("datetime(created_at) >= datetime(?)", [startOfToday])
          .count('id as count');

        const totalProducts = await db('products').count('id as count');

        // 7-day revenue trend
        const last7Days = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          d.setDate(d.getDate() - i);
          const start = d.toISOString();
          
          const endDay = new Date(d);
          endDay.setHours(23, 59, 59, 999);
          const end = endDay.toISOString();
          
          const dailyRev = await db('transactions')
            .whereRaw("datetime(created_at) >= datetime(?)", [start])
            .whereRaw("datetime(created_at) <= datetime(?)", [end])
            .sum('total_amount as total');
            
          last7Days.push({
            date: start.split('T')[0],
            amount: dailyRev[0].total || 0
          });
        }

        return {
          totalRevenue: revenue[0].total || 0,
          totalOrders: count[0].count || 0,
          todayRevenue: todayRevenue[0].total || 0,
          todayOrders: todayCount[0].count || 0,
          newProductsToday: newProductsToday[0].count || 0,
          totalProducts: totalProducts[0].count || 0,
          salesTrend: last7Days
        };
      } catch (error) {
        console.error('IPC: Get stats failed:', error);
        return { totalRevenue: 0, totalOrders: 0, todayRevenue: 0, todayOrders: 0, newProductsToday: 0, totalProducts: 0, salesTrend: [] };
      }
    });

    ipcMain.handle('login', async (event, { username, password }) => {
      console.log('IPC: Login attempt:', username);
      try {
        if (!db) {
          console.error('IPC: Login failed - Database not initialized');
          return { success: false, message: 'System starting up, please wait...' };
        }
        const user = await db('users').where({ username, password }).first();
        if (user) {
          console.log('IPC: Login successful for', username);
          return { success: true, user: { username: user.username, role: user.role } };
        }
        console.log('IPC: Login failed - Invalid credentials for', username);
        return { success: false, message: 'Invalid credentials' };
      } catch (error) {
        console.error('IPC: Login error:', error);
        return { success: false, message: 'Database error: ' + error.message };
      }
    });

    ipcMain.handle('get-settings', async () => {
      try {
        const settings = await db('settings').where({ id: 1 }).first();
        return settings;
      } catch (error) {
        console.error('IPC: Get settings failed:', error);
        return null;
      }
    });

    ipcMain.handle('update-settings', async (event, settingsData) => {
      try {
        await db('settings').where({ id: 1 }).update({
          bill_name: settingsData.bill_name,
          bill_logo: settingsData.bill_logo,
          phone: settingsData.phone,
          address: settingsData.address
        });
        return { success: true };
      } catch (error) {
        console.error('IPC: Update settings failed:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('update-credentials', async (event, { username, currentPassword, newUsername, newPassword, skipPasswordCheck }) => {
      try {
        // Find user case-insensitively to be safe
        const userRow = await db('users')
          .whereRaw('LOWER(username) = ?', [username.toLowerCase()])
          .first();

        if (!userRow) {
          return { success: false, message: 'Current username not found in database.' };
        }

        // Verify current password unless explicitly skipping
        if (!skipPasswordCheck) {
          if (userRow.password !== currentPassword) {
            return { success: false, message: 'Current password is incorrect.' };
          }
        }

        const updates = {};
        let finalUsername = userRow.username;

        // Handle username change: only if it's actually different (case-sensitive)
        if (newUsername && newUsername !== userRow.username) {
          const exists = await db('users')
            .whereRaw('LOWER(username) = ?', [newUsername.toLowerCase()])
            .whereNot({ id: userRow.id }) 
            .first();
            
          if (exists) {
            // User requested: "remove beore one and update new one"
            // So we delete the old conflicting user to make room
            await db('users').where({ id: exists.id }).delete();
            console.log(`Force Update: Deleted conflicting user ID ${exists.id} with username ${newUsername}`);
          }
          
          updates.username = newUsername;
          finalUsername = newUsername;
        }

        // Handle password change
        if (newPassword) {
          updates.password = newPassword;
        }

        // If something changed, update the DB
        if (Object.keys(updates).length > 0) {
          await db('users').where({ id: userRow.id }).update(updates);
        }

        // Always return success if we reached here (even if no-op)
        return { success: true, newUsername: finalUsername };
      } catch (error) {
        console.error('IPC: Update credentials failed:', error);
        return { success: false, message: 'Database error: ' + error.message };
      }
    });

  } catch (error) {
    console.error('Fatal: Database initialization failed:', error);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(__dirname, '../renderer/assets/logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/renderer/index.html'));
  }
}

app.whenReady().then(async () => {
  await setupDatabase();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
