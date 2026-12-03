const express = require('express');
const cors = require('cors');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const app = express();
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

// Get Packages from Super Admin - SOURCE OF TRUTH
app.get('/api/config/package', async (req,res)=>{
  let config = await prisma.superAdminConfig.findUnique({where:{id:'core'}});
  if(!config){
    config = await prisma.superAdminConfig.create({
      data:{
        id:'core',
        basicPrice: 800,
        standardPrice: 1500,
        premiumPrice: 3500,
        mpesaPaybill: '756756',
        mpesaAccount: '500467',
        dtbAccountNo: '0982834001',
        dtbBranch: 'Greenspan',
        dtbAccountName: 'KLINIK TELEHEALTH LIMITED'
      }
    });
  }
  res.json(config);
});

// Update Packages by Super Admin
app.put('/api/admin/config/package', async (req,res)=>{
  const { basicPrice, standardPrice, premiumPrice } = req.body;
  const updated = await prisma.superAdminConfig.update({
    where:{id:'core'},
    data:{ basicPrice, standardPrice, premiumPrice }
  });
  res.json(updated);
});

// Pharmacy Signup
app.post('/api/pharmacies/signup', async (req,res)=>{
  const data = req.body;
  const newPharmacy = await prisma.pharmacy.create({ data });
  res.json(newPharmacy);
});

// List Pending Pharmacies for Super Admin
app.get('/api/admin/pharmacies', async (req,res)=>{
  const list = await prisma.pharmacy.findMany({where:{status:'pending_approval'}});
  res.json(list);
});

// Approve
app.post('/api/admin/pharmacies/:id/approve', async (req,res)=>{
  const updated = await prisma.pharmacy.update({
    where:{id:req.params.id},
    data:{status:'active', paymentStatus:'approved'}
  });
  res.json(updated);
});
/ Serve React frontend
app.use(express.static(path.join(__dirname, 'dist')));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});
const PORT = process.env.PORT || 8080;
app.listen(PORT, ()=>console.log('AfyaConnect running on '+PORT));
