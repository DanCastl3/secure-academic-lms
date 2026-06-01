document.addEventListener("DOMContentLoaded", () => {

    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }
        if (response.status === 412) {
            console.error("Cambio de contraseña forzado.");
            window.location.href = 'cambiar-contrasena-forzado.html';
            return true;
        }
        return false;
    }

    
    function showFeedbackModal(title, message, isError = false, onCloseCallback = null) {
        const modal = document.createElement('div');
        modal.id = 'feedback-modal';
        modal.style.cssText = `
            position: fixed; z-index: 10000; left: 0; top: 0; width: 100%; height: 100%;
            overflow: auto; background-color: rgba(0,0,0,0.6); display: flex;
            align-items: center; justify-content: center;
            font-family: 'Roboto', sans-serif;
        `;

        const titleColor = isError ? '#D9534F' : '#0078ff';

        modal.innerHTML = `
            <div style="background-color: #fff; border-radius: 12px; padding: 25px 30px; width: 400px; max-width: 90%; text-align: center; box-shadow: 0 5px 15px rgba(0,0,0,0.3); animation: popUp 0.3s ease forwards;">
                <h2 style="margin-top: 10px; color: ${titleColor}; font-weight: 700;">${title}</h2>
                <p style="font-size: 16px; color: #555; line-height: 1.6;">${message}</p>
                <button id="close-feedback-modal" style="background-color: ${titleColor}; color: white; border: none; padding: 12px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; width: 100%; font-weight: bold; margin-top: 20px;">
                    Cerrar
                </button>
            </div>
            <style>
                @keyframes popUp { 
                    from { transform: scale(0.8); opacity: 0; } 
                    to { transform: scale(1); opacity: 1; } 
                }
            </style>
        `;
        document.body.appendChild(modal);

        const closeModal = () => {
            modal.remove();
            if (onCloseCallback) {
                onCloseCallback(); 
            }
        };
        document.getElementById('close-feedback-modal').onclick = closeModal;
    }

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);
    if (document.getElementById("nombre-usuario")) {
        document.getElementById("nombre-usuario").textContent = usuario.username;
    }

    const form = document.getElementById('editar-alumno-form');
    const feedbackMessage = document.getElementById('feedback-message');
    const params = new URLSearchParams(window.location.search);
    const matricula = params.get('matricula');

    if (!matricula) {
        alert('Error: No se proporcionó la matrícula del alumno.');
        window.location.href = 'admin-ver-alumnos.html';
        return;
    }

    async function cargarDatosAlumno() {
        try {
            const response = await fetch(`http://localhost:3001/api/alumnos/${matricula}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error('No se pudo cargar la información del alumno.');

            const alumno = await response.json();

            document.getElementById('matricula').value = alumno.matricula || '';
            document.getElementById('nombres').value = alumno.nombres || '';
            document.getElementById('ape_pat').value = alumno.ape_pat || '';
            document.getElementById('ape_mat').value = alumno.ape_mat || '';
            document.getElementById('email').value = alumno.email || '';
            document.getElementById('cve_carrera').value = alumno.cve_carrera || '';
            document.getElementById('id_dependencia').value = alumno.id_dependencia || '';

        } catch (error) {
            console.error('Error al cargar datos:', error);
            feedbackMessage.textContent = 'Error al cargar los datos del alumno.';
            feedbackMessage.className = 'feedback-text error';
        }
    }

    cargarDatosAlumno();

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        feedbackMessage.textContent = 'Guardando cambios...';
        feedbackMessage.className = 'feedback-text';

        const formData = new FormData(form);
        const alumnoData = Object.fromEntries(formData.entries());
        alumnoData.cve_carrera = parseInt(alumnoData.cve_carrera);
        alumnoData.id_dependencia = parseInt(alumnoData.id_dependencia);

        try {
            const response = await fetch(`http://localhost:3001/api/alumnos/${matricula}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(alumnoData)
            });

            if (manejarErrorAutenticacion(response)) return;

            const result = await response.json();

            if (response.ok) {
                
                showFeedbackModal(
                    '¡Éxito!',
                    result.mensaje || 'Alumno actualizado correctamente.',
                    false, 
                    () => { window.location.href = 'admin-ver-alumnos.html'; } 
                );

            } else {
                let errorMsg = result.error || 'Error desconocido al actualizar.';
                if (result.errors && Array.isArray(result.errors)) {
                    errorMsg = result.errors.map(e => e.msg).join(' ');
                }
                showFeedbackModal('Error', errorMsg, true);
                feedbackMessage.textContent = `Error (${response.status}): ${errorMsg}`;
                feedbackMessage.className = 'feedback-text error';
            }
        } catch (error) {
            console.error('Error al guardar cambios:', error);
            showFeedbackModal('Error de Conexión', 'No se pudo conectar con el servidor.', true);
            feedbackMessage.textContent = 'Error de conexión o al procesar la solicitud.';
            feedbackMessage.className = 'feedback-text error';
        }
    });

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});