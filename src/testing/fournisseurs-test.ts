import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

/**
 * Fournisseurs communs aux tests unitaires : les appels HTTP sont simulés
 * (aucune requête ne part vers l'API) et le routeur n'a aucune route.
 */
export const FOURNISSEURS_TEST = [provideHttpClient(), provideHttpClientTesting(), provideRouter([])];
