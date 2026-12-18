const BOSSES = [
  { id: 1, name: "Hắc Phong Lang Vương", hp: 150, atk: 30, def: 15, rate: 10, exp: 120, coin: 300, drops: [
    { name: "Hắc Lang Trảo", type: "weapon", atk: 80, def: 20, val: 1500 },
    { name: "Lang Bì Giáp", type: "armor", atk: 30, def: 90, val: 1500 }
  ]},
  { id: 2, name: "Xích Hỏa Mãng Xà", hp: 400, atk: 75, def: 40, rate: 8, exp: 350, coin: 800, drops: [
    { name: "Xích Hỏa Kiếm", type: "weapon", atk: 220, def: 60, val: 4000 },
    { name: "Hỏa Lân Chiến Giáp", type: "armor", atk: 80, def: 250, val: 4000 }
  ]},
  { id: 3, name: "Băng Sương Cự Viên", hp: 1000, atk: 180, def: 95, rate: 6, exp: 900, coin: 2000, drops: [
    { name: "Hàn Băng Phá Thiên Kích", type: "weapon", atk: 550, def: 150, val: 10000 },
    { name: "Băng Tinh Hộ Tâm Giáp", type: "armor", atk: 180, def: 600, val: 10000 }
  ]}
];
BOSSES.push(
  { id: 4, name: "U Minh Huyết Ma", hp: 2500, atk: 420, def: 220, rate: 4, exp: 2500, coin: 5000, drops: [
    { name: "Huyết Ma Đoạt Hồn Đao", type: "weapon", atk: 1300, def: 350, val: 25000 },
    { name: "U Minh Ma Hoàng Bào", type: "armor", atk: 400, def: 1400, val: 25000 }
  ]},
  { id: 5, name: "Thái Cổ Thần Long", hp: 6000, atk: 950, def: 500, rate: 2, exp: 7000, coin: 15000, drops: [
    { name: "Long Ngâm Thần Kiếm", type: "weapon", atk: 3200, def: 900, val: 60000 },
    { name: "Thái Cổ Long Lân Giáp", type: "armor", atk: 1000, def: 3500, val: 60000 }
  ]},
  { id: 6, name: "Hỗn Độn Ma Đế", hp: 14000, atk: 2100, def: 1100, rate: 1, exp: 20000, coin: 40000, drops: [
    { name: "Hỗn Độn Khai Thiên Phủ", type: "weapon", atk: 8000, def: 2500, val: 150000 },
    { name: "Bất Diệt Hỗn Độn Thần Y", type: "armor", atk: 2800, def: 8500, val: 150000 }
  ]}
);
module.exports = { BOSSES };
