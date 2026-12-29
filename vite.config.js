import { defineConfig } from 'vite';
export default defineConfig(({mode})=>({base:mode==='pages'?'/wayloom/':'/',root:'web',build:{outDir:'../dist',emptyOutDir:true},server:{proxy:{'/api':'http://127.0.0.1:8000','/maps':'http://127.0.0.1:8000'}}}));
