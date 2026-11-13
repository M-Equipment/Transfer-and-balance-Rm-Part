const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

// Logger ดู Request ที่เข้ามา
app.use((req, res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// Database Connection Pool
const pool = mysql.createPool({
  host: '172.16.41.9',
  user: 'pmd',
  password: 'pmd445566',
  database: 'rm_part',
  port: 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true
});

// ทดสอบเชื่อมต่อ Database และตรวจสอบตาราง history
pool.getConnection()
  .then(async conn => {
    console.log('✅ Database connected successfully!');
    conn.release();
    await ensureHistoryFkSectionColumn();
  })
  .catch(err => {
    console.error('❌ Database connection failed:', err.message);
  });

// ตรวจสอบหรือสร้างคอลัมน์ fk_section ในตาราง history หากยังไม่มี
async function ensureHistoryFkSectionColumn() {
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM `history` LIKE 'fk_section'");
    if (cols.length === 0) {
      await pool.query("ALTER TABLE `history` ADD COLUMN `fk_section` VARCHAR(100) DEFAULT NULL AFTER `widthdraw_user`");
      console.log('✅ เพิ่มคอลัมน์ fk_section ในตาราง history เรียบร้อยแล้ว');
    }
  } catch (err) {
    console.warn('⚠️ Note on history.fk_section column check:', err.message);
  }
}

async function handleInternalLotQuery(req, res, defaultStorageLocation = null, filterBySection = true) {
  const { emp_id } = req.query;
  const storageLocationFilter = req.query.storage_location || req.query.storage_prefix || defaultStorageLocation;

  // สำหรับหน้า Center และ Consumable Part: ให้ทุก user มองเห็นข้อมูลทั้งหมดโดยไม่กรอง section
  const isCenterOrConsumable = !filterBySection || (storageLocationFilter && (
    String(storageLocationFilter).toUpperCase().startsWith('CENTER') ||
    String(storageLocationFilter).toUpperCase().startsWith('AS')
  ));

  try {
    let sql = `
      SELECT 
        il.index_lot,
        il.batch,
        il.invoice,
        s.name AS section_lot,
        il.post_date,
        il.material_code,
        il.item_code,
        il.external_lot,
        il.quantity,
        il.unit,
        il.storage_location
      FROM internal_lot il
      INNER JOIN data d ON il.index_lot = d.internal_lot
      LEFT JOIN section s ON il.section_lot = s.index_section
      WHERE d.status = 1
    `;

    const params = [];

    if (storageLocationFilter) {
      let pattern = String(storageLocationFilter).trim().replace(/\*/g, '%');
      if (!pattern.includes('%')) {
        pattern = `${pattern}%`;
      }
      sql += ` AND UPPER(TRIM(COALESCE(il.storage_location, ''))) LIKE UPPER(?)`;
      params.push(pattern);
    }

    // กรองสิทธิ์ตาม Section เฉพาะหน้า Internal เท่านั้น (หน้า Center และ Consumable Part ให้ทุก user เห็นข้อมูลทั้งหมด)
    if (!isCenterOrConsumable && emp_id) {
      const [empRows] = await pool.query(
        'SELECT fk_section FROM employee WHERE emp_id = ?',
        [emp_id]
      );

      if (empRows.length > 0) {
        const user = empRows[0];
        const userSecStr = user.fk_section ? String(user.fk_section) : '';
        const userSections = userSecStr.split(',').map(s => s.trim()).filter(Boolean);
        const isSection20 = userSections.includes('20');

        if (!isSection20) {
          if (userSections.length > 0) {
            sql += ` AND il.section_lot IN (?)`;
            params.push(userSections);
          } else {
            sql += ` AND 1 = 0`;
          }
        }
      }
    }

    const [rows] = await pool.query(sql, params);
    res.json(rows);

  } catch (error) {
    console.error('Database Error:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลได้' });
  }
}

// 1. GET /api/internal-lot (กรอง section: section 20 เห็นทั้งหมด, section อื่นเห็นเฉพาะ section ตัวเอง)
app.get('/api/internal-lot', (req, res) => handleInternalLotQuery(req, res, null, true));

// 1.1 GET /api/consumable-part (ทุก user เห็นข้อมูลทั้งหมด ไม่กรอง section)
app.get('/api/consumable-part', (req, res) => handleInternalLotQuery(req, res, 'AS*', false));

// 1.2 GET /api/center (ทุก user เห็นข้อมูลทั้งหมด ไม่กรอง section)
app.get('/api/center', (req, res) => handleInternalLotQuery(req, res, 'CENTER', false));


// 2. POST /api/login
app.post('/api/login', async (req, res) => {
  const { emp_id, password } = req.body;

  try {
    const [rows] = await pool.query(
      'SELECT emp_id, emp_name, admin, status, fk_section FROM employee WHERE emp_id = ? AND password = ?',
      [emp_id, password]
    );

    if (rows.length > 0) {
      res.json(rows[0]);
    } else {
      res.status(401).json({ error: 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง' });
    }
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
  }
});

// 3. GET /api/employees
app.get('/api/employees', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT emp_id, emp_name, admin, status, fk_section 
      FROM employee 
      ORDER BY emp_id ASC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Database Error:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลพนักงานได้' });
  }
});

// 4. GET /api/sections
app.get('/api/sections', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT index_section, name FROM section ORDER BY index_section ASC');
    res.json(rows);
  } catch (error) {
    console.error('Database Error:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูล section ได้' });
  }
});

// 5. POST /api/employees
app.post('/api/employees', async (req, res) => {
  const { emp_id, emp_name, admin, sections, password } = req.body;

  try {
    const [existing] = await pool.query('SELECT emp_id FROM employee WHERE emp_id = ?', [emp_id]);
    if (existing.length > 0) {
      return res.status(400).json({ error: `รหัสพนักงาน ${emp_id} นี้มีอยู่ในระบบแล้ว` });
    }

    const fk_section = Array.isArray(sections) && sections.length > 0 ? sections.join(',') : null;
    const userPassword = password || '1234';

    await pool.query(
      `INSERT INTO employee (emp_id, emp_name, password, admin, status, fk_section) 
       VALUES (?, ?, ?, ?, 1, ?)`,
      [emp_id, emp_name, userPassword, admin, fk_section]
    );

    res.json({ message: 'เพิ่มพนักงานสำเร็จเรียบร้อย!' });
  } catch (error) {
    console.error('Insert Employee Error:', error);
    res.status(500).json({ error: 'ไม่สามารถบันทึกข้อมูลพนักงานได้ เกิดข้อผิดพลาดทางเซิร์ฟเวอร์' });
  }
});

// 6. POST /api/internal-lot/withdraw
app.post('/api/internal-lot/withdraw', async (req, res) => {
  const {
    index_lot,
    batch,
    invoice,
    material_code,
    item_code,
    external_lot,
    withdraw_qty,
    unit,
    withdraw_user,
    location
  } = req.body;

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT quantity, storage_location FROM internal_lot WHERE index_lot = ? FOR UPDATE',
      [index_lot]
    );

    if (!rows || rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'ไม่พบข้อมูล Lot นี้ในระบบ' });
    }

    // ตรวจสอบสิทธิ์: หากเป็นหน้า Center หรือ Consumable Part (AS*) ผู้เบิกต้องเป็น Section 20 เท่านั้น
    const locUpper = String(rows[0].storage_location || '').trim().toUpperCase();
    if (locUpper.startsWith('CENTER') || locUpper.startsWith('AS')) {
      if (!withdraw_user) {
        await connection.rollback();
        return res.status(403).json({ message: 'กรุณาระบุผู้ทำรายการเบิก' });
      }
      const [emp] = await connection.query('SELECT fk_section FROM employee WHERE emp_id = ?', [withdraw_user]);
      const userSecs = emp.length > 0 ? String(emp[0].fk_section || '').split(',').map(s => s.trim()) : [];
      if (!userSecs.includes('20')) {
        await connection.rollback();
        return res.status(403).json({ message: 'ไม่มีสิทธิ์ทำรายการเบิก: สินค้าหมวดนี้อนุญาตเฉพาะ Section 20 เท่านั้น' });
      }
    }

    const currentQty = Number(rows[0].quantity);
    const qtyToWithdraw = Number(withdraw_qty);

    if (currentQty < qtyToWithdraw) {
      await connection.rollback();
      return res.status(400).json({ message: 'ยอดคงเหลือไม่เพียงพอสำหรับการเบิก' });
    }

    await connection.query(
      'UPDATE internal_lot SET quantity = quantity - ? WHERE index_lot = ?',
      [qtyToWithdraw, index_lot]
    );

    // -----------------------------------------------------------------
    // 📍 ตัดยอดในตาราง process8 ตาม Location ที่เลือก เพื่อให้จำนวนตรงกันเสมอ
    // -----------------------------------------------------------------
    const cleanBatch = String(batch ?? '').trim();
    const remainingWarehouseQty = Math.max(0, currentQty - qtyToWithdraw);

    if (cleanBatch) {
      try {
        // 1. ดึง location master map (name -> index_location และ index_location -> name)
        const [locMaster] = await connection.query('SELECT index_location, name FROM `location`');
        const nameToId = new Map();
        const idToName = new Map();
        locMaster.forEach(l => {
          if (l.name && l.index_location) {
            const cleanName = String(l.name).trim();
            const cleanId = String(l.index_location).trim();
            nameToId.set(cleanName.toLowerCase(), cleanId);
            idToName.set(cleanId, cleanName);
          }
        });

        // 2. Parse Location ที่ต้องการตัดยอด (เช่น "A1-1:10" หรือ "A1-1:10, A3-1:5")
        const deductById = new Map();
        const locationInput = location || req.body.location;
        if (locationInput) {
          const locParts = String(locationInput).split(',').map(s => s.trim()).filter(Boolean);
          locParts.forEach(part => {
            const colonIdx = part.lastIndexOf(':');
            let locName = part;
            let dQty = qtyToWithdraw;
            if (colonIdx !== -1) {
              locName = part.substring(0, colonIdx).trim();
              dQty = Number(part.substring(colonIdx + 1).trim()) || 0;
            }
            const cleanLocName = locName.trim();
            const matchedId = nameToId.get(cleanLocName.toLowerCase()) || cleanLocName;

            // บันทึกทั้ง ID, ชื่อจริง, และตัวพิมพ์เล็ก เพื่อให้ค้นหาหักยอดได้ถูกต้อง 100%
            deductById.set(String(matchedId), (deductById.get(String(matchedId)) || 0) + dQty);
            deductById.set(cleanLocName, (deductById.get(cleanLocName) || 0) + dQty);
            deductById.set(cleanLocName.toLowerCase(), (deductById.get(cleanLocName.toLowerCase()) || 0) + dQty);
          });
        }

        // 3. ดึงข้อมูล process8 ของ batch นี้
        let p8TableName = 'process8';
        let p8Rows = [];
        try {
          const [r] = await connection.query(
            'SELECT * FROM `process8` WHERE `batch` = ? OR CAST(`batch` AS CHAR) = ? FOR UPDATE',
            [cleanBatch, cleanBatch]
          );
          p8Rows = r;
        } catch (tblErr) {
          if (tblErr.code === 'ER_NO_SUCH_TABLE') {
            p8TableName = 'Process8';
            const [r2] = await connection.query(
              'SELECT * FROM `Process8` WHERE `batch` = ? OR CAST(`batch` AS CHAR) = ? FOR UPDATE',
              [cleanBatch, cleanBatch]
            );
            p8Rows = r2;
          } else {
            throw tblErr;
          }
        }

        // 4. คำนวณตัดยอด location ใน process8 ตรงตาม Location และลำดับที่เลือก
        for (const p8Row of p8Rows) {
          const locStr = String(p8Row.location || '').trim();
          let newLocationValue = '';

          if (remainingWarehouseQty > 0) {
            if (locStr.includes('|')) {
              // รูปแบบ "32,17|32:100,17:100"
              const [idsPart, pairsPart] = locStr.split('|');
              const pairs = pairsPart ? pairsPart.split(',').map(s => s.trim()).filter(Boolean) : [];

              const remainingIds = [];
              const updatedPairs = [];

              pairs.forEach(pair => {
                const colonIdx = pair.lastIndexOf(':');
                const id = colonIdx !== -1 ? pair.substring(0, colonIdx).trim() : pair.trim();
                const currQty = colonIdx !== -1 ? (Number(pair.substring(colonIdx + 1).trim()) || 0) : 0;

                const cleanId = String(id).trim();
                const cleanName = idToName.get(cleanId) || cleanId;
                const deductAmt = deductById.get(cleanId)
                  || deductById.get(cleanName)
                  || deductById.get(cleanName.toLowerCase())
                  || deductById.get(cleanId.toLowerCase())
                  || 0;
                const newQty = Math.max(0, currQty - deductAmt);

                if (newQty > 0) {
                  remainingIds.push(id);
                  updatedPairs.push(`${id}:${newQty}`);
                }
              });

              newLocationValue = updatedPairs.length > 0 ? `${remainingIds.join(',')}|${updatedPairs.join(',')}` : '';
            } else if (locStr) {
              newLocationValue = remainingWarehouseQty > 0 ? locStr : '';
            }
          } else {
            // หากยอดคงเหลือในคลังเป็น 0 -> เคลียร์ location ใน process8 ให้ว่าง
            newLocationValue = '';
          }

          const pkField = p8Row.id !== undefined ? 'id' : (p8Row.index_process8 !== undefined ? 'index_process8' : null);
          if (pkField) {
            await connection.query(
              `UPDATE \`${p8TableName}\` SET \`location\` = ? WHERE \`${pkField}\` = ?`,
              [newLocationValue, p8Row[pkField]]
            );
          } else {
            await connection.query(
              `UPDATE \`${p8TableName}\` SET \`location\` = ? WHERE \`batch\` = ? OR CAST(\`batch\` AS CHAR) = ?`,
              [newLocationValue, cleanBatch, cleanBatch]
            );
          }
          console.log(`[Withdraw] ตัดยอด process8 batch=${cleanBatch} location: "${locStr}" -> "${newLocationValue}" (คลังคงเหลือ: ${remainingWarehouseQty})`);
        }
      } catch (p8Err) {
        console.error('⚠️ ข้อผิดพลาดในการตัดยอด process8:', p8Err.message);
      }
    }

    const [maxIdRows] = await connection.query(
      'SELECT COALESCE(MAX(index_history), 0) + 1 AS next_id FROM history'
    );
    const nextIndexHistory = maxIdRows[0].next_id;

    // ดึง fk_section ของผู้ทำรายการเบิก
    let userFkSection = req.body.fk_section ? String(req.body.fk_section) : null;
    if (withdraw_user) {
      const [empRows] = await connection.query('SELECT fk_section FROM employee WHERE emp_id = ?', [withdraw_user]);
      if (empRows.length > 0 && empRows[0].fk_section) {
        userFkSection = String(empRows[0].fk_section);
      }
    }

    try {
      await connection.query(
        `INSERT INTO history (
          index_history,
          widthdraw_date, 
          batch, 
          invoice, 
          material_code, 
          item_code, 
          external_lot, 
          widthdraw_qty, 
          unit, 
          widthdraw_user,
          fk_section
        ) VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          nextIndexHistory,
          String(batch ?? ''),
          String(invoice ?? ''),
          String(material_code ?? ''),
          String(item_code ?? ''),
          String(external_lot ?? ''),
          qtyToWithdraw,
          String(unit ?? ''),
          String(withdraw_user ?? ''),
          userFkSection
        ]
      );
    } catch (insertErr) {
      if (insertErr.code === 'ER_BAD_FIELD_ERROR') {
        await connection.query(
          `INSERT INTO history (
            index_history,
            widthdraw_date, 
            batch, 
            invoice, 
            material_code, 
            item_code, 
            external_lot, 
            widthdraw_qty, 
            unit, 
            widthdraw_user
          ) VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nextIndexHistory,
            String(batch ?? ''),
            String(invoice ?? ''),
            String(material_code ?? ''),
            String(item_code ?? ''),
            String(external_lot ?? ''),
            qtyToWithdraw,
            String(unit ?? ''),
            String(withdraw_user ?? '')
          ]
        );
      } else {
        throw insertErr;
      }
    }

    await connection.commit();
    return res.json({ success: true, message: 'เบิกสินค้าสำเร็จ' });

  } catch (error) {
    if (connection) await connection.rollback();
    console.error('SQL Withdraw Error:', error);
    return res.status(500).json({
      message: `เกิดข้อผิดพลาดที่ฐานข้อมูล: ${error.sqlMessage || error.message}`
    });
  } finally {
    if (connection) connection.release();
  }
});

// 7. GET /api/withdraw-history
app.get('/api/withdraw-history', async (req, res) => {
  const { emp_id } = req.query;

  try {
    let sql = `
      SELECT 
        h.index_history,
        DATE_FORMAT(h.widthdraw_date, '%Y-%m-%d %H:%i:%s') AS widthdraw_date,
        h.batch,
        h.invoice,
        h.material_code,
        h.item_code,
        h.external_lot,
        h.widthdraw_qty,
        h.unit,
        h.widthdraw_user AS withdraw_user_id,
        COALESCE(e.emp_name, h.widthdraw_user, '-') AS withdraw_user_name,
        COALESCE(h.fk_section, e.fk_section) AS fk_section,
        COALESCE(h.fk_section, e.fk_section) AS withdraw_user_section
      FROM history h
      LEFT JOIN employee e ON h.widthdraw_user = e.emp_id
    `;

    const params = [];

    // ถ้า fk_section = 20 ให้แสดงทั้งหมดตามเดิม ถ้าไม่ใช่ให้แสดงเฉพาะ fk_section ที่ user นั้นดูแล
    if (emp_id) {
      const [empRows] = await pool.query(
        'SELECT fk_section FROM employee WHERE emp_id = ?',
        [emp_id]
      );

      if (empRows.length > 0) {
        const userSecStr = empRows[0].fk_section ? String(empRows[0].fk_section) : '';
        const userSections = userSecStr.split(',').map(s => s.trim()).filter(Boolean);
        const isSection20 = userSections.includes('20');

        if (!isSection20) {
          if (userSections.length > 0) {
            const conditions = userSections.map(() => 'FIND_IN_SET(?, COALESCE(h.fk_section, e.fk_section))').join(' OR ');
            sql += ` WHERE (${conditions})`;
            params.push(...userSections);
          } else {
            sql += ` WHERE 1 = 0`;
          }
        }
      }
    }

    sql += ` ORDER BY h.index_history DESC`;

    const [rows] = await pool.query(sql, params);
    console.log(`[API] ดึงข้อมูล history สำเร็จ: ${rows.length} รายการ`);
    return res.json(rows);
  } catch (error) {
    console.error('❌ SQL History Error:', error.message);
    return res.status(500).json({
      error: error.message,
      sqlMessage: error.sqlMessage
    });
  }
});

// 8. GET /api/process8/location-info
app.get('/api/process8/location-info', async (req, res) => {
  const { batch } = req.query;

  if (!batch) {
    return res.json([]);
  }

  const cleanBatch = String(batch).trim();

  try {
    // โหลด location name map ก่อน (index_location -> name)
    const [locRows] = await pool.query('SELECT index_location, name FROM `location`');
    const locMap = {};
    locRows.forEach(r => { locMap[String(r.index_location)] = r.name; });

    // ตรวจสอบยอดคงเหลือจริงใน internal_lot สำหรับ batch นี้ เพื่อให้ยอด location ตรงกับคลังเสมอ
    let realWarehouseQty = null;
    try {
      const [lotRows] = await pool.query(
        'SELECT quantity FROM internal_lot WHERE batch = ? OR CAST(batch AS CHAR) = ?',
        [cleanBatch, cleanBatch]
      );
      if (lotRows.length > 0) {
        realWarehouseQty = Number(lotRows[0].quantity);
      }
    } catch (e) {
      console.warn('Note on fetching internal_lot quantity:', e.message);
    }

    let p8TableName = 'process8';
    let rows;
    try {
      const [result] = await pool.query(
        'SELECT * FROM `process8` WHERE `batch` = ? OR CAST(`batch` AS CHAR) = ?',
        [cleanBatch, cleanBatch]
      );
      rows = result;
    } catch (tableErr) {
      if (tableErr.code === 'ER_NO_SUCH_TABLE') {
        p8TableName = 'Process8';
        const [result2] = await pool.query(
          'SELECT * FROM `Process8` WHERE `batch` = ? OR CAST(`batch` AS CHAR) = ?',
          [cleanBatch, cleanBatch]
        );
        rows = result2;
      } else {
        throw tableErr;
      }
    }

    // Map index_location -> location name พร้อมตรวจสอบซิงค์ยอดให้ตรงกับคลังจริง
    const mappedRows = [];
    for (const row of rows) {
      let locStr = String(row.location || '').trim();
      let location_name = locStr;

      if (locStr.includes('|')) {
        const parts = locStr.split('|');
        const ids = parts[0].split(',').map(s => s.trim()).filter(Boolean);
        const qtyPairs = parts[1] ? parts[1].split(',').map(s => s.trim()).filter(Boolean) : [];

        if (locStr.includes('|')) {
          const newParts = locStr.split('|');
          const newIds = newParts[0].split(',').map(s => s.trim());
          const namePart = newIds.map(id => locMap[id] || id).join(',');

          const newQtyPairs = newParts[1] ? newParts[1].split(',') : [];
          const namedPairs = newQtyPairs.map(pair => {
            const colonIdx = pair.lastIndexOf(':');
            const id = colonIdx !== -1 ? pair.substring(0, colonIdx).trim() : pair.trim();
            const q = colonIdx !== -1 ? pair.substring(colonIdx + 1).trim() : undefined;
            const name = locMap[id] || id;
            return q !== undefined ? `${name}:${q}` : name;
          }).join(',');

          location_name = `${namePart}|${namedPairs}`;
        } else {
          location_name = locStr;
        }
      } else if (locStr) {
        location_name = locMap[locStr.trim()] || locStr;
      }

      mappedRows.push({ ...row, location: locStr, location_name });
    }

    console.log(`[API process8] Query batch="${cleanBatch}", found ${rows.length} rows`);
    return res.json(mappedRows);

  } catch (error) {
    console.error('-----------------------------');
    console.error('❌ SQL process8 Error:');
    console.error('Code:', error.code);
    console.error('Errno:', error.errno);
    console.error('SQL Message:', error.sqlMessage);
    console.error('Raw SQL:', error.sql);
    console.error('-----------------------------');

    return res.status(500).json({
      error: 'ไม่สามารถดึงข้อมูล location จาก process8 ได้',
      code: error.code,
      sqlMessage: error.sqlMessage || error.message
    });
  }
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

const PORT = process.env.PORT || 5001;
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend Server running on port ${PORT} (เข้าถึงได้ทั้ง localhost และ IP เครือข่าย :${PORT})`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ ข้อผิดพลาด: พอร์ต ${PORT} กำลังถูกใช้งานอยู่แล้ว! (EADDRINUSE)`);
    console.error(`👉 สาเหตุ: มี Node ตัวเดิมเปิดค้างอยู่ที่พอร์ต ${PORT} (เช่น terminal ที่รัน node server.js จาก Desktop ค้างอยู่)`);
  } else {
    console.error('Server error:', err);
  }
});