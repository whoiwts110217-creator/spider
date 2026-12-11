import assert from 'node:assert/strict';
import {resolveControl,targetFrom,CONTROL_PRESETS} from '../extension/lib/semantic-controls.js';
const cases=[
  [
    [
      {
        "id": 7,
        "role": "button",
        "label": "Open"
      },
      {
        "id": 2,
        "role": "button",
        "label": "Save"
      }
    ],
    {
      "role": "button",
      "label": "Save"
    },
    2
  ],
  [
    [
      {
        "id": 9,
        "role": "button",
        "label": "Save",
        "stable": {
          "domId": "a"
        }
      },
      {
        "id": 1,
        "role": "button",
        "label": "Save",
        "stable": {
          "domId": "b"
        }
      }
    ],
    {
      "role": "button",
      "label": "Save",
      "stable": {
        "domId": "b"
      }
    },
    1
  ],
  [
    [
      {
        "id": 1,
        "role": "button",
        "label": "Save"
      },
      {
        "id": 2,
        "role": "button",
        "label": "Save"
      }
    ],
    {
      "role": "button",
      "label": "Save"
    },
    null
  ],
  [
    [
      {
        "n": 4,
        "type": "Button",
        "name": "Open",
        "aid": "openFile",
        "enabled": true
      }
    ],
    {
      "role": "Button",
      "label": "Open",
      "stable": {
        "aid": "openFile"
      }
    },
    4
  ],
  [
    [
      {
        "n": 4,
        "type": "Button",
        "name": "Open",
        "aid": "other"
      }
    ],
    {
      "role": "Button",
      "label": "Open",
      "stable": {
        "aid": "openFile"
      }
    },
    null
  ],
  [
    [
      {
        "id": 4,
        "role": "button",
        "label": "Save",
        "disabled": true
      }
    ],
    {
      "role": "button",
      "label": "Save"
    },
    null
  ],
  [
    [
      {
        "n": 3,
        "type": "Edit",
        "name": "Password",
        "pw": true
      }
    ],
    {
      "role": "Edit",
      "label": "Password"
    },
    null
  ],
  [
    [
      {
        "id": 4,
        "role": "textbox",
        "label": " Search  Drive "
      }
    ],
    {
      "role": "textbox",
      "label": "search drive"
    },
    4
  ],
  [
    [],
    {
      "role": "button",
      "label": "Save"
    },
    null
  ],
  [
    [
      {
        "id": 1,
        "role": "button",
        "label": "Save"
      }
    ],
    {
      "role": "link",
      "label": "Save"
    },
    null
  ]
];
for(const [items,t,want] of cases){const r=resolveControl(items,t);assert.equal(r.ok?r.id:null,want)}
assert.deepEqual(targetFrom({role:'button',label:'Open',stable:{domId:'abc',secret:'never'}}),{role:'button',label:'Open',stable:{domId:'abc'}});
assert.equal(CONTROL_PRESETS.length,6);
console.log('PASS: 12 semantic control checks');
