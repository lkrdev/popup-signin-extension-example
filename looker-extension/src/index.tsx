import React from 'react'
import ReactDOM from 'react-dom'
import { ExtensionProvider40 } from '@looker/extension-sdk-react'
import { App } from './App'

ReactDOM.render(
  <ExtensionProvider40>
    <App />
  </ExtensionProvider40>,
  document.getElementById('app') || document.body
)
