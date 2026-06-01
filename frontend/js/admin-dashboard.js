document.addEventListener("DOMContentLoaded", () => {

   
    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada o inválida. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }

        if (response.status === 412) {
            console.error("Cambio de contraseña forzado. Redirigiendo a pantalla de cambio.");
            window.location.href = 'cambiar-contrasena-forzado.html'; 
            return true;
        }

        return false;
    }


    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    const usuario = usuarioString ? JSON.parse(usuarioString) : null;

    if (!token || !usuario || usuario.rol !== 'ADMIN') {
        localStorage.removeItem('token');
        localStorage.removeItem('usuario');
        window.location.href = 'login.html';
        return;
    }

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }


    async function verificarSesion() {
        try {
           
            const response = await fetch(`http://localhost:3001/api/alumnos`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            manejarErrorAutenticacion(response);

        } catch (error) {
            console.error("Error de red al verificar sesión del dashboard:", error);
        }
    }

    verificarSesion();

    console.log("Panel de administración cargado para:", usuario.username);
});