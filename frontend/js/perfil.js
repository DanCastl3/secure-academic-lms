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
    if (!token || !usuarioString) {
        window.location.href = 'login.html';
        return;
    }

    const usuario = JSON.parse(usuarioString);
    if (usuario.rol !== 'ALUMNO') {
        window.location.href = 'login.html';
        return;
    }

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");

    const nombresInput = document.getElementById("perfil-nombres");
    const apellidosInput = document.getElementById("perfil-apellidos");
    const matriculaInput = document.getElementById("perfil-matricula");
    const emailInput = document.getElementById("perfil-email");
    const carreraInput = document.getElementById("perfil-carrera");
    const facultadInput = document.getElementById("perfil-facultad");
    const curpInput = document.getElementById("perfil-curp");
    const telefonoInput = document.getElementById("perfil-telefono");
    const celularInput = document.getElementById("perfil-celular");


    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    async function cargarPerfil() {
        try {
            const response = await fetch('http://localhost:3001/api/alumnos/mi-perfil', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                throw new Error('No se pudo cargar la información del perfil.');
            }

            const data = await response.json();

            if (nombresInput) nombresInput.value = data.nombres || '';
            if (apellidosInput) apellidosInput.value = `${data.ape_pat || ''} ${data.ape_mat || ''}`;
            if (matriculaInput) matriculaInput.value = data.matricula || '';
            if (emailInput) emailInput.value = data.email || '';
            if (carreraInput) carreraInput.value = data.nombre_carrera || 'No asignada';
            if (facultadInput) facultadInput.value = data.nombre_dependencia || 'No asignada';
            if (curpInput) curpInput.value = data.curp || 'No registrado';
            if (telefonoInput) telefonoInput.value = data.telefono || 'No registrado';
            if (celularInput) celularInput.value = data.celular || 'No registrado';

            if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = data.nombres || usuario.username;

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