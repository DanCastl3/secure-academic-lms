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
    if (!token || !usuarioString) { window.location.href = 'login.html'; return; }
    const usuario = JSON.parse(usuarioString);
    if (usuario.rol !== 'ADMIN') {
        alert('Acceso denegado.'); localStorage.removeItem('token'); localStorage.removeItem('usuario');
        window.location.href = 'login.html'; return;
    }
    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    const form = document.getElementById('registro-alumno-form');
    const feedbackMessage = document.getElementById('feedback-message');

    if (!form) {
        console.error("Error: No se encontró el formulario 'registro-alumno-form'.");
        return;
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        feedbackMessage.textContent = 'Registrando alumno...';
        feedbackMessage.className = 'feedback-text';

        const passwordInput = form.querySelector('[name="password"]');
        if (passwordInput && passwordInput.value.length < 8) {
            feedbackMessage.textContent = 'Error: La contraseña debe tener al menos 8 caracteres.';
            feedbackMessage.className = 'feedback-text error';
            return;
        }

        const formData = new FormData(form);
        const alumnoData = Object.fromEntries(formData.entries());

        alumnoData.cve_carrera = parseInt(alumnoData.cve_carrera) || null;
        alumnoData.id_dependencia = parseInt(alumnoData.id_dependencia) || null;

        let response;
        try {
            response = await fetch('http://localhost:3001/api/alumnos', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(alumnoData)
            });

            if (manejarErrorAutenticacion(response)) {
                return;
            }

            const result = await response.json();

            if (response.ok) {
                feedbackMessage.textContent = result.mensaje || 'Alumno registrado con éxito!';
                feedbackMessage.classList.add('success');
                form.reset();
                setTimeout(() => { window.location.href = 'admin-ver-alumnos.html'; }, 1500);
            } else {
                let errorMsg = result.error || 'Error desconocido al registrar al alumno.';
                if (result.errors && Array.isArray(result.errors)) {
                    errorMsg = result.errors.map(e => e.msg).join(' ');
                }
                feedbackMessage.textContent = `Error (${response.status}): ${errorMsg}`;
                feedbackMessage.classList.add('error');
            }
        } catch (error) {
            console.error('Error de red:', error);
            if (typeof response === 'undefined' || (response.status !== 401 && response.status !== 403 && response.status !== 412)) {
                feedbackMessage.textContent = 'Error de conexión con el servidor.';
                feedbackMessage.classList.add('error');
            }
        }
    });

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault(); localStorage.removeItem('token'); localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});