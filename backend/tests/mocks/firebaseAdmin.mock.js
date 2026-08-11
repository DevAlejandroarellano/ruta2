// Mock de Firebase Admin para pruebas.
// Un token de prueba valido tiene la forma "uid:<identificador>".
// Cualquier otro token se rechaza como invalido.

module.exports = {

    firebaseAuth: {

        verifyIdToken: async (token) => {

            if (
                typeof token !== "string" ||
                !token.startsWith("uid:")
            ) {
                throw new Error("Token de prueba invalido");
            }

            const uid = token.slice(4);

            return {
                uid,
                email: `${uid}@test.local`,
                name: `Usuario ${uid}`,
            };

        },

    },

};
