import test from 'node:test';
import assert from 'node:assert/strict';
import {gridColumns, gridSettings, validateGrid, childConfig} from '../.test-build/grid-layout.js';

test('columns use container width, with the default two-column threshold at 728px', () => {
  const config = {type:'custom:tabbed-card-grid',cards:[]};
  assert.deepEqual([0,320,360,727,728,900,1200].map(w=>gridColumns(w,config)),[1,1,1,1,2,2,2]);
  assert.equal(gridColumns(2000,{...config,max_columns:4}),4);
  assert.equal(gridColumns(727,{...config,gap:7}),2);
  assert.equal(gridColumns(728,{...config,max_columns:1}),1);
  assert.equal(gridColumns(NaN,config),1);
  assert.deepEqual(gridSettings(config),{max_columns:2,min_column_width:360,gap:8});
});

test('invalid settings and spans fail explicitly; metadata is removed without mutating configs', () => {
  const config = {type:'custom:tabbed-card-grid',cards:[]};
  for(const patch of [{max_columns:0},{max_columns:5},{max_columns:1.5},{max_columns:'2'},
    {min_column_width:0},{min_column_width:Infinity},{gap:-1},{gap:NaN},{cards:null},
    {cards:[{}]},{cards:[{type:'markdown',tabbed_grid:{span:2}}]},
    {cards:[{type:'markdown',tabbed_grid:null}]}]) assert.throws(()=>validateGrid({...config,...patch}));
  const card={type:'markdown',content:'Example',tabbed_grid:{span:'full',future:true},extra:{keep:true}};
  const child=childConfig(card);assert.equal(child.tabbed_grid,undefined);
  child.extra.keep=false;assert.equal(card.extra.keep,true);assert.equal(card.tabbed_grid.span,'full');
  validateGrid({...config,gap:0.5,min_column_width:0.5,cards:[card]});
});
