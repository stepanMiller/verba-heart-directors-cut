'use strict';
// Run offline with node tests/calculators.cjs. No patient records or network calls.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {score2, prevent, validate, sample, mmolPerMg} = require('../assets/equations.js');
const profile = {age:50,sex:'m',smoke:true,sbp:140,tc:5.5,hdl:1.3,region:3,
                 egfr:90,bmi:25,diabetes:false,treated:false,statin:false};
const percent = (values, digits=1) => values.map(v => Number((100*v).toFixed(digits)));
const mg = x => x * 0.02586;
const probability = x => assert.ok(Number.isFinite(x) && x >= 0 && x <= 1, String(x));

test('Teaching profile and conversion constant stay fixed', () => {
  assert.deepEqual(sample,profile);
  assert.equal(mmolPerMg,0.02586);
  assert.equal(validate(profile,'unknown')?.field,'kind');
});

// SCORE2 Working Group, EHJ 2021, abstract, doi:10.1093/eurheartj/ehab309.
test('SCORE2, published 50-year-old example, both sexes and extreme risk regions', () => {
  for (const [sex,expected] of [['m',[5.9,14.0]],['f',[4.2,13.7]]]) {
    const {regions}=score2({...profile,sex});
    assert.deepEqual(percent([regions[0],regions[3]]),expected);
  }
});

// SCORE2-OP Working Group, EHJ 2021, graphical abstract (p. 2456),
// doi:10.1093/eurheartj/ehab312. Use the inputs printed in the graphic.
test('SCORE2-OP, published 75-year-old example, all four regions', () => {
  for (const [sex,expected] of [['m',[16,21,24,37]],['f',[14,18,28,44]]]) {
    const op=score2({...profile,age:75,sex,tc:4.5,hdl:1.4});
    assert.equal(op.model,'SCORE2-OP');
    assert.deepEqual(percent(op.regions,0),expected);
  }
});

// Khan et al., Circulation 2024, doi:10.1161/CIRCULATIONAHA.123.067626.
// Supplementary Table S25 and companion workbook, reported with the base model at
// https://www.martingmayer.com/preventr/reference/estimate_risk (examples).
test('PREVENT base model, female case, CVD/ASCVD/HF, 10 and 30 years', () => {
  const r=prevent({...profile,sex:'f',smoke:false,sbp:160,treated:true,diabetes:true,
    tc:mg(200),hdl:mg(45),bmi:35});
  assert.deepEqual(percent(r.ten),[14.7,9.2,8.1]);
  assert.deepEqual(percent(r.thirty),[53.0,35.4,39.0]);
});

test('PREVENT base model, male case, 66 years (preventr base example)', () => {
  const r=prevent({...profile,age:66,sbp:148,diabetes:true,statin:true,
    tc:mg(188),hdl:mg(52),egfr:67,bmi:30});
  assert.deepEqual(percent(r.ten),[22.4,14.2,13.8]);
  assert.equal(r.thirty,null);
});

test('Frozen regression values for the synthetic PREVENT demonstration', () => {
  const r=prevent(sample);
  assert.deepEqual(percent(r.ten),[6.5,4.3,2.6]);
  assert.deepEqual(percent(r.thirty),[29.7,19.6,15.2]);
});

test('Age transitions, region dispatch, horizon and finite probabilities', () => {
  for (const sex of ['f','m']) {
    for (let age=29;age<=90;age++) {
      for (const region of [0,1,2,3]) {
        const e=score2({...profile,sex,region,age});
        if (age<40 || age>89) {
          assert.equal(e.error?.field,'age');
          assert.equal(e.ten,undefined);
        } else {
          assert.equal(e.model,age<70?'SCORE2':'SCORE2-OP');
          assert.equal(e.ten,e.regions[region]);
          assert.equal(e.regions.length,4);
          e.regions.forEach(probability);
        }
      }
      const a=prevent({...profile,sex,age});
      if (age<30 || age>79) {
        assert.equal(a.error?.field,'age');
        assert.equal(a.ten,undefined);
        assert.equal(a.thirty,undefined);
      } else {
        assert.equal(a.ten.length,3);
        a.ten.forEach(probability);
        if (age<=59) {
          assert.equal(a.thirty.length,3);
          a.thirty.forEach(probability);
        } else assert.equal(a.thirty,null);
      }
    }
  }
});

test('Exact inclusive limits, both sides of each interval and invalid numeric inputs', () => {
  for (const [fn,field,min,max,step] of [
    [score2,'sbp',90,200,1], [prevent,'sbp',90,200,1],
    [score2,'tc',3,8,.001], [score2,'hdl',.5,3,.001],
    [prevent,'tc',mg(130),mg(320),mg(1)], [prevent,'hdl',mg(20),mg(100),mg(1)],
    [prevent,'bmi',18.5,39.9,.1], [prevent,'egfr',15,140,.1]
  ]) {
    for (const v of [min,max]) assert.equal(fn({...profile,[field]:v}).error,undefined);
    for (const v of [min-step,max+step,NaN,Infinity,null,undefined,'']) {
      const r=fn({...profile,[field]:v});
      assert.equal(r.error?.field,field);
      assert.equal(r.ten,undefined);
    }
  }
  for (const fn of [score2,prevent]) {
    for (const [k,v] of [['sex',''],['smoke',1],['age',50.5],['age',NaN],['sbp',130.5]]) {
      assert.ok(fn({...profile,[k]:v}).error);
    }
  }
  assert.equal(score2({...profile,tc:3,hdl:3}).error?.field,'hdl');
});

test('ESC teaching exclusions, shared fields, PREVENT flags', () => {
  for (const age of [50,75]) {
    for (const [field,v] of [['region',-1],['region',4],['region',1.5],['diabetes',true],
          ['diabetes',null],['egfr',59.9],['egfr',NaN],['statin',true],['statin',undefined]]) {
      const r=score2({...profile,age,[field]:v});
      assert.equal(r.error?.field,field);
      assert.equal(r.ten,undefined);
    }
    assert.equal(score2({...profile,age,egfr:60}).error,undefined);
  }
  for (const k of ['diabetes','treated','statin']) {
    assert.ok(prevent({...profile,[k]:null}).error);
    assert.equal(prevent({...profile,[k]:true}).error,undefined);
  }
  assert.deepEqual(prevent({...profile,region:0}),prevent(profile));
});

test('Endpoint-specific predictors are isolated in the base equations', () => {
  for (const sex of ['f','m']) for (const period of ['ten','thirty']) {
    const p={...profile,sex};
    const baseline=prevent(p)[period];
    const alteredWeight=prevent({...p,bmi:36})[period];
    const alteredLipids=prevent({...p,tc:7.9,hdl:1.2,statin:true})[period];
    assert.deepEqual(alteredWeight.slice(0,2),baseline.slice(0,2));
    assert.notEqual(alteredWeight[2],baseline[2]);
    assert.equal(alteredLipids[2],baseline[2]);
    assert.notEqual(alteredLipids[0],baseline[0]);
    assert.notEqual(alteredLipids[1],baseline[1]);
  }
});
