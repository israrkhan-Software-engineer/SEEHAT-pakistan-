const http = require('http');

const testLogin = (username, password) => {
  return new Promise((resolve) => {
    const postData = JSON.stringify({ username, password });
    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ username, status: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ username, status: res.statusCode, raw: data });
          }
        });
      }
    );
    req.on('error', (err) => resolve({ username, error: err.message }));
    req.write(postData);
    req.end();
  });
};

async function main() {
  const testAccounts = [
    { u: 'admin', p: 'Admin@12345' },
    { u: '@admin', p: 'Admin@12345' },
    { u: 'israr', p: 'Password@12345' },
    { u: '@israr', p: 'Password@12345' },
    { u: 'receptionist', p: 'Password@12345' },
    { u: '@receptionist', p: 'Password@12345' },
    { u: 'lab_technician', p: 'Password@12345' },
    { u: '@lab_technician', p: 'Password@12345' },
    { u: 'pharmacist', p: 'Password@12345' },
    { u: '@pharmacist', p: 'Password@12345' },
  ];

  console.log('\n--- TESTING LOGIN RESULTS ---');
  for (const acc of testAccounts) {
    const r = await testLogin(acc.u, acc.p);
    console.log(
      acc.u.padEnd(16),
      'Status:',
      r.status,
      'Success:',
      r.body?.success,
      'Role:',
      r.body?.user?.role || 'N/A'
    );
  }
}

main();
