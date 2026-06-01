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
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'PROFESOR') {
        window.location.href = 'login.html';
        return;
    }

    const usuario = JSON.parse(usuarioString);

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");

    const nombresInput = document.getElementById("perfil-nombres");
    const apellidosInput = document.getElementById("perfil-apellidos");
    const cveInput = document.getElementById("perfil-cve");
    const emailInput = document.getElementById("perfil-email");
    const facultadInput = document.getElementById("perfil-facultad");
    const telefonoInput = document.getElementById("perfil-telefono");


    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    async function cargarPerfil() {
        try {
            const response = await fetch('http://localhost:3001/api/profesores/mi-perfil', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                throw new Error('No se pudo cargar la información del perfil.');
            }

            const data = await response.json();

            if (nombresInput) nombresInput.value = data.nombre || '';
            if (apellidosInput) apellidosInput.value = `${data.ape_pat || ''} ${data.ape_mat || ''}`;
            if (cveInput) cveInput.value = data.cve_profesor || '';
            if (emailInput) emailInput.value = data.email || '';
            if (facultadInput) facultadInput.value = data.nombre_dependencia || 'No asignada';
            if (telefonoInput) telefonoInput.value = data.telefono || 'No registrado';

            if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = data.nombre || usuario.username;

        } catch (error) {
            console.error("Error al cargar el perfil:", error);
            if (nombresInput) nombresInput.value = "Error al cargar datos.";
        }
    }

    cargarPerfil();

    const logoutBtn = document.getElementById('logout-button-perfil');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});