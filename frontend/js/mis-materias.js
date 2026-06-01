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
    const materiasTbody = document.getElementById("materias-tbody");

    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

   
    async function cargarMaterias() {
        try {
            const response = await fetch('http://localhost:3001/api/alumnos/mis-materias', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                throw new Error('No se pudo cargar la información de las materias.');
            }

            const materias = await response.json();

            materiasTbody.innerHTML = '';

            if (materias.length === 0) {
                materiasTbody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align:center;">Aún no estás inscrito en ninguna materia.</td>
                </tr>
            `;
                return;
            }

            materias.forEach(materia => {
                const tr = document.createElement('tr');

                let calificacionHtml = '';
                if (materia.calificacion === null) {
                    calificacionHtml = `<span style="color: #555; font-style: italic;">Cursando</span>`;
                } else {
                    const calif = parseFloat(materia.calificacion);
                    const color = calif >= 60 ? '#006400' : '#D9534F'; 
                    calificacionHtml = `<strong style="color: ${color};">${calif.toFixed(2)}</strong>`;
                }

                tr.innerHTML = `
                    <td>${materia.semestre || 'N/A'}</td>
                    <td>${materia.nombre_materia || 'Sin nombre'}</td>
                    <td>${materia.nombre_profesor || 'No asignado'}</td>
                    <td style="text-align: center;">${calificacionHtml}</td>
                `;
                materiasTbody.appendChild(tr);
            });

        } catch (error) {
            console.error("Error al cargar las materias:", error);
            materiasTbody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align:center; color: red;">Error al cargar las materias.</td>
            </tr>
        `;
        }
    }

    cargarMaterias();

    const logoutBtn = document.getElementById('logout-button-materias');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});