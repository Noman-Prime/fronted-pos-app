import React, {useState} from 'react';
import {render, fireEvent, screen, waitFor} from '@testing-library/react-native';
import Auth from '../src/screens/Auth';
import POS from '../src/screens/POS';
import {PaymentModal} from '../src/screens/Orders';
import {makeApi, API_URL} from '../src/api';

const response=(status,data)=>({status,ok:status>=200&&status<300,text:async()=>JSON.stringify(data)});
const originalFetch=global.fetch;
afterEach(()=>{global.fetch=originalFetch; jest.restoreAllMocks();});
function loginFields(){
  fireEvent.changeText(screen.getByPlaceholderText('Email address'),'TEST@example.com');
  fireEvent.changeText(screen.getByPlaceholderText('Password'),'example-pass');
  fireEvent.press(screen.getByText('Sign in'));
}
test('login validates required email',async()=>{
  const onLogin=jest.fn();
  render(<Auth onLogin={onLogin}/>);
  fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText('Enter your email.')).toBeTruthy();
  expect(onLogin).not.toHaveBeenCalled();
});
test('login sends normalized credentials and receives token',async()=>{
  const onLogin=jest.fn();
  global.fetch=jest.fn().mockResolvedValue(response(200,{success:true,token:'test-token'}));
  render(<Auth onLogin={onLogin}/>);
  loginFields();
  await waitFor(()=>expect(onLogin).toHaveBeenCalledWith('test-token'));
  expect(global.fetch).toHaveBeenCalledWith(API_URL+'/user/login',expect.objectContaining({method:'POST',body:JSON.stringify({email:'test@example.com',password:'example-pass'})}));
});
test('rejected login shows backend error',async()=>{
  global.fetch=jest.fn().mockResolvedValue(response(401,{success:false,message:'Invalid credentials'}));
  const onLogin=jest.fn();
  render(<Auth onLogin={onLogin}/>);
  loginFields();
  expect(await screen.findByText('Invalid credentials')).toBeTruthy();
  expect(onLogin).not.toHaveBeenCalled();
});
test('authenticated API sends bearer token and invalidates unauthorized sessions',async()=>{
  const unauthorized=jest.fn();
  global.fetch=jest.fn().mockResolvedValue(response(401,{message:'Session expired'}));
  await expect(makeApi('token',unauthorized)('/user/my')).rejects.toThrow('Session expired');
  expect(global.fetch).toHaveBeenCalledWith(API_URL+'/user/my',expect.objectContaining({headers:expect.objectContaining({Authorization:'Bearer token'})}));
  expect(unauthorized).toHaveBeenCalledTimes(1);
});
const order={id:'order1',status:'OPEN',orderNumber:'T-01',orderType:'TAKEAWAY',subtotal:1200,discount:0,total:1200,payments:[],items:[]};
test('POS adds an item to mobile ticket, saves takeaway order, opens settlement',async()=>{
  const onSaved=jest.fn(),onPayment=jest.fn(),onOpenOrder=jest.fn();
  const api=jest.fn(async path=>{
    if(path==='/menu/categery/get/all')return {menuGroups:[{id:'g1',name:'Mains'}]};
    if(path==='/menu/item/get/all')return {menuItems:[{id:'m1',name:'Karahi',price:1200,groupId:'g1',active:true}]};
    if(path==='/deal/get/all')return {deals:[]};
    if(path==='/table/get/all')return {tables:[]};
    if(path==='/order/create')return {order};
    throw Error('Unexpected '+path);
  });
  function Harness(){
    const [draft,setDraft]=useState({cart:[],orderType:'TAKEAWAY',tableId:'',discount:'0',orderId:null});
    return <POS api={api} user={{businessId:'b1'}} draft={draft} setDraft={setDraft} onSaved={onSaved} onPayment={onPayment} onOpenOrder={onOpenOrder}/>;
  }
  render(<Harness/>);
  fireEvent.press(await screen.findByText('Karahi'));
  fireEvent.press(screen.getByText(/View ticket \(1\)/));
  fireEvent.press(screen.getByText('Save & settle'));
  await waitFor(()=>expect(onPayment).toHaveBeenCalledWith(order));
  expect(onSaved).toHaveBeenCalledWith(order);
  expect(api).toHaveBeenCalledWith('/order/create',{method:'POST',body:{businessId:'b1',orderType:'TAKEAWAY',discount:0,items:[{itemType:'MENU_ITEM',quantity:1,menuItemId:'m1'}]}});
});
test('cash payment settles exact balance and reports change',async()=>{
  const complete={...order,status:'COMPLETED',payments:[{method:'CASH',amount:1200}]};
  const api=jest.fn(async path=>({order:path.includes('/complete/')?complete:order}));
  const onComplete=jest.fn();
  render(<PaymentModal api={api} order={order} onClose={jest.fn()} onComplete={onComplete}/>);
  fireEvent.changeText(screen.getByPlaceholderText('Cash received (PKR)'),'1500');
  fireEvent.press(screen.getByText('Confirm payment & complete'));
  await waitFor(()=>expect(onComplete).toHaveBeenCalledWith(complete,300));
  expect(api).toHaveBeenCalledWith('/order/complete/order1',{method:'POST',body:{paymentMethod:'CASH',paidAmount:1200}});
});
test('insufficient cash does not write a payment',async()=>{
  const api=jest.fn(async()=>({order}));
  const onComplete=jest.fn();
  render(<PaymentModal api={api} order={order} onClose={jest.fn()} onComplete={onComplete}/>);
  fireEvent.changeText(screen.getByPlaceholderText('Cash received (PKR)'),'500');
  fireEvent.press(screen.getByText('Confirm payment & complete'));
  expect(await screen.findByText('Cash received must cover the amount due.')).toBeTruthy();
  expect(api.mock.calls.every(([path])=>path==='/order/get/order1')).toBe(true);
  expect(onComplete).not.toHaveBeenCalled();
});
test('part-paid order settles only outstanding amount',async()=>{
  const partial={...order,payments:[{method:'CASH',amount:400}]};
  const complete={...partial,status:'COMPLETED',payments:[...partial.payments,{method:'CARD',amount:800}]};
  const api=jest.fn(async path=>({order:path.includes('/complete/')?complete:partial}));
  const onComplete=jest.fn();
  render(<PaymentModal api={api} order={partial} onClose={jest.fn()} onComplete={onComplete}/>);
  fireEvent.press(screen.getByText('Card'));
  fireEvent.press(screen.getByText('Confirm payment & complete'));
  await waitFor(()=>expect(onComplete).toHaveBeenCalledWith(complete,0));
  expect(api).toHaveBeenCalledWith('/payment/create',{method:'POST',body:{orderId:'order1',method:'CARD',amount:800}});
  expect(api).toHaveBeenCalledWith('/order/complete/order1',{method:'POST',body:{}});
});

test('admin category creation sends validated backend payload and reloads list',async()=>{
  const Admin=require('../src/screens/Admin').default;
  let created=false;
  const api=jest.fn(async path=>{
    if(path==='/order/get/all')return {orders:[]};
    if(path==='/payment/get/all')return {payments:[]};
    if(path==='/inventery/get/all')return {inventoryItems:[]};
    if(path==='/table/get/all')return {tables:[]};
    if(path==='/menu/categery/get/all')return {menuGroups:created?[{id:'new-cat',name:'Test category',category:'FOOD',sortOrder:1}]:[]};
    if(path==='/menu/categery/create'){created=true;return {success:true};}
    throw Error('Unexpected '+path);
  });
  render(<Admin api={api} user={{businessId:'b1'}} onOpenOrder={jest.fn()} onPOS={jest.fn()}/>);
  fireEvent.press(screen.getByText('Categories'));
  fireEvent.press(await screen.findByText('Add category'));
  fireEvent.changeText(screen.getByPlaceholderText('Category name'),'Test category');
  fireEvent.changeText(screen.getByPlaceholderText('Sort order'),'1');
  fireEvent.press(screen.getByText('Save changes'));
  await waitFor(()=>expect(api).toHaveBeenCalledWith('/menu/categery/create',{method:'POST',body:{businessId:'b1',name:'Test category',category:'FOOD',sortOrder:1}}));
  expect(await screen.findByText('Test category')).toBeTruthy();
});

test('receipt displays ticket, purchased items, payment and cash change',()=>{
  const {Receipt}=require('../src/screens/Orders');
  render(<Receipt order={{...order,status:'COMPLETED',items:[{id:'i1',nameSnapshot:'Karahi',quantity:1,lineTotal:1200}],payments:[{id:'p1',method:'CASH',amount:1200}]}} change={300}/>);
  expect(screen.getByText('T-01')).toBeTruthy();
  expect(screen.getByText('Karahi × 1')).toBeTruthy();
  expect(screen.getByText('CASH')).toBeTruthy();
  expect(screen.getByText('PKR 300')).toBeTruthy();
  expect(screen.getByText('Print receipt')).toBeTruthy();
  expect(screen.getByText('Share receipt PDF')).toBeTruthy();
});
