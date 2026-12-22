// Сайтқа керек Firebase функциялары ғана. Жинау: npm run build:firebase → js/firebase.js
export { initializeApp } from "firebase/app";
export * as A from "./firebase-auth.js";
export * as F from "./firebase-store.js";
