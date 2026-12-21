import test from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { handleWishRequest } from '../lib/wishes.js';
import { people } from '../public/team.js';

const hash = pbkdf2Sync('fixture','test',100000,32,'sha256').toString('hex');
const verifiers = Object.fromEntries(people.map(({id}) => [id, {salt:'test',hash}]));
const profiles = Object.fromEntries(people.map(({id}) => [id, {closing:'Test closing'}]));
const release = Date.parse('2026-12-22T05:00:00Z');

function fixture(localPreview = false) {
  const records = new Map();
  const store = {
    list: async prefix => ({keys:[...records.keys()].filter(key => key.startsWith(prefix))}),
    read: async key => records.get(key),
    write: async (key,value) => records.set(key,value)
  };
  const post = (member, action, body) => handleWishRequest(new Request('http://localhost/api/'+member+'/'+action,
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{store,verifiers,profiles,localPreview});
  const login = async member => (await post(member,'unlock',{password:'fixture'})).json();
  const send = (session,to) => post(to,'wish',{session,id:crypto.randomUUID(),text:'Cheers!',signature:['M1,1l0.1 0Q1,1 4,4']});
  return {login,send,store,post};
}

test('release and distinct recipients are both required',async t=>{
  t.mock.method(Date,'now',()=>release-1);
  const {login,send,store,post}=fixture();
  const {session}=await login('daria');
  await store.write('wishes/daria/old',{text:'Older wish',createdAt:'2026-11-01'});
  for (const to of ['shak','shak','alex','hanna']) assert.equal((await send(session,to)).status,201);
  assert.equal((await login('daria')).given.length,3);
  await send(session,'olya');
  const locked=await login('daria');
  assert.equal(locked.wishes,null);
  assert.equal(locked.profile,null);
  Date.now.mock.mockImplementation(()=>release);
  const ready=await (await post('daria','unlock',{session})).json();
  assert.deepEqual(ready.wishes,['Older wish']);
  assert.ok(ready.profile.closing);
});

test('Shak waits for release only, everyone else must include Shak',async t=>{
  t.mock.method(Date,'now',()=>release-1);
  const {login,send,post}=fixture();
  assert.equal((await login('shak')).wishes,null);
  Date.now.mock.mockImplementation(()=>release);
  const shak=await login('shak');
  assert.equal(shak.required,0);
  assert.deepEqual(shak.wishes,[]);
  const daria=(await login('daria')).session;
  for (const to of ['alex','hanna','olya','vlad']) await send(daria,to);
  assert.equal((await login('daria')).profile,null);
  assert.equal((await send(daria,'daria')).status,400);
  assert.equal((await post('shak','unlock',{session:daria})).status,403);
  assert.equal((await send({...daria,member:'alex'},'shak')).status,401);
  await send(daria,'shak');
  assert.ok((await login('daria')).profile);
  assert.equal((await login('shak')).wishes[0].text,'Cheers!');
});

test('only a signed-in local preview can skip the release and wish requirements',async t=>{
  t.mock.method(Date,'now',()=>release-1);
  for (const local of [false,true]) {
    const {login,post}=fixture(local);
    const {session,wishes}=await login('daria');
    assert.equal(wishes,null);
    const result=await (await post('daria','unlock',{session,preview:true})).json();
    assert.equal(Boolean(result.profile),local);
    assert.deepEqual(result.wishes,local ? [] : null);
    assert.deepEqual(result.given,[]);
    assert.equal((await post('shak','unlock',{session,preview:true})).status,403);
    assert.equal((await post('daria','unlock',{preview:true})).status,401);
  }
});

test('local previews replay the reveal while eligible members open it once', async t => {
  t.mock.method(Date, 'now', () => release - 1);
  const {login, send, post} = fixture(true);
  const {session} = await login('daria');
  const open = (preview = false) => post('daria', 'unlock', {session, open:true, preview});
  assert.equal((await open()).status, 403);
  for (let attempt = 0; attempt < 3; attempt++) {
    const preview = await (await post('daria', 'unlock', {session, preview:true})).json();
    assert.equal(preview.opened, false);
    assert.equal((await (await open(true)).json()).opened, true);
  }
  for (const to of ['shak','alex','hanna','olya']) await send(session, to);
  assert.equal((await open()).status, 403);
  Date.now.mock.mockImplementation(() => release);
  assert.equal((await login('daria')).opened, false);
  assert.equal((await login('daria')).opened, false);
  assert.equal((await post('hanna', 'unlock', {session, open:true})).status, 403);
  assert.equal((await open()).status, 200);
  assert.equal((await login('daria')).opened, true);
  const other = await login('hanna');
  assert.equal((await post('hanna','unlock',{session:other.session,open:true})).status,403);
  for (const to of ['shak','alex','daria','olya']) await send(other.session, to);
  assert.equal((await login('hanna')).opened, false);
});

test('a sender can reopen and edit only their own sent wish', async t => {
  t.mock.method(Date,'now',()=>release);
  const {login,send,store,post} = fixture();
  const daria = await login('daria'), hanna = await login('hanna');
  const signature = ['M2,2l0.1 0Q2,2 5,5'];
  const read = async session => post('shak','sent',{session});
  assert.equal((await read(daria.session)).status, 404);
  await send(daria.session,'shak');
  await send(hanna.session,'shak');
  assert.deepEqual((await login('daria')).editable, ['shak']);
  const before = await (await read(daria.session)).json();
  assert.equal(before.text, 'Cheers!');

  // An ID in an edit request is ignored: Hanna's note must survive.
  const other = (await store.read('given/2026/hanna/shak')).id;
  const mine = (await store.read('given/2026/daria/shak')).id;
  const {createdAt} = await store.read('wishes/shak/'+mine);
  const edit = await post('shak','wish',{session:daria.session,edit:true,id:other,text:'Edited',signature});
  assert.equal(edit.status, 201);
  assert.deepEqual(await store.read('wishes/shak/'+mine), {text:'Edited',signature,createdAt});
  assert.equal((await store.read('wishes/shak/'+other)).text, 'Cheers!');
  assert.equal((await login('shak')).wishes.length, 2);
  assert.equal((await login('daria')).given.length, 1);
  assert.equal((await post('shak','sent',{})).status, 401);
});

test('wishes sent before editing existed still count but cannot be edited', async () => {
  const {login,store,post} = fixture();
  await store.write('given/2026/daria/shak',{sent:true});
  const {session,given,editable} = await login('daria');
  assert.deepEqual([given,editable], [['shak'],[]]);
  assert.equal((await post('shak','wish',{session,edit:true,text:'x',signature:['M1,1Q1,1 4,4']})).status, 404);
});
