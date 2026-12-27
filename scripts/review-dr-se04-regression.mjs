/* Run: node FulfillOps_DR01_regression.mjs path/to/ReconciliationPage.tsx
 * Executes the exact loadOrder function extracted from the submitted source.
 * React state setters and HTTP APIs are test doubles; NOT a browser/DB integration test.
 */
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
const filename = process.argv[2] ?? 'frontend/src/features/reconciliation/ReconciliationPage.tsx';
const source = fs.readFileSync(filename, 'utf8');
const start = source.indexOf('  async function loadOrder(event: FormEvent)');
const end = source.indexOf('  async function submitSupplement', start);
assert(start >= 0 && end > start, 'Cannot locate loadOrder in the reviewed version');
const code = stripTypeScriptTypes(source.slice(start,end));
const noop = () => {};
const idA = '11111111-1111-4111-8111-111111111111';
const idB = '22222222-2222-4222-8222-222222222222';
const rowA = {id:idA,order_code:'hung-se04-001'};
const rowB = {id:idB,order_code:'hung-se04-002'};
const firstPage = Array.from({length:20}, (_,i)=>({id:'other-'+i,order_code:'other-'+i}));
async function run(query,pages,status='CONFIRMED') {
  let order=null,error='',calls=[];
  const mockOrders = {listOrders:async ({page}) => ({items:pages[page-1]??[],pagination:{total_pages:pages.length}})};
  const mockReconcile = {order:async id=>{calls.push(id);return {order_id:id,order_status:status}}};
  const create = new Function('orderId','ordersApi','reconciliationApi','setOrder','setError','setBusy','setNotice','setSupplement','setSupplementReason','setCloseReason','setCancelReasons','setLosses','errorText',code+'\nreturn loadOrder;');
  await create(query,mockOrders,mockReconcile,v=>order=v,v=>error=v,noop,noop,noop,noop,noop,noop,noop,e=>e.message)({preventDefault:noop});
  return {order,error,calls};
}
const cases = [
 ['wrong code / single recipient-name match', 'hung-se04-099', [[rowA]], 'CONFIRMED', null],
 ['exact code on page 2', 'hung-se04-002', [firstPage,[rowB]], 'CONFIRMED', idB],
 ['exact code, case-insensitive', 'HUNG-SE04-001', [[rowA,rowB]], 'CONFIRMED', idA],
 ['ambiguous partial code', 'hung-se04', [[rowA,rowB]], 'CONFIRMED', null],
 ['valid exact UUID', idA, [], 'CONFIRMED', idA],
 ['UUID of draft order', idA, [], 'DRAFT', null],
 ['no results', 'missing', [[]], 'CONFIRMED', null],
];
let fail=0;
for(const [name,query,pages,status,expected] of cases){
 const actual=await run(query,pages,status);
 const ok=(actual.order?.order_id??null)===expected && (expected!==null || !!actual.error);
 console.log((ok?'PASS':'FAIL')+' | '+name+' | expected='+expected+' | actual='+(actual.order?.order_id??null)+' | error='+actual.error);
 if(!ok)fail++;
}
console.log('Summary: '+(cases.length-fail)+'/'+cases.length+' PASS');
process.exitCode=fail?1:0;
