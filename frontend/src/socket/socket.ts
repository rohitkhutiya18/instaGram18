import {io} from 'socket.io-client'
export const socket = io('http://localhost:8080',{
    autoConnect:false,
    auth: (callback) => {
        callback({ token: window.sessionStorage.getItem("accessToken") });
    },
})