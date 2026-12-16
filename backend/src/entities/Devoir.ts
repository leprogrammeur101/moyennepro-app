import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany } from "typeorm";
import { Classe } from "./Classe";
import { Periode } from "./Periode";
import { Note } from "./Note";

import { TypeDevoir, BAREME_MAX, COEFFICIENT_PAR_TYPE } from "../lib/devoir.constantes";

// Ré-exporté ici pour que les imports existants continuent de fonctionner.
export { TypeDevoir, BAREME_MAX, COEFFICIENT_PAR_TYPE };

@Entity("devoirs")
export class Devoir {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Classe, (classe) => classe.devoirs, { onDelete: "CASCADE" })
  classe!: Classe;

  @ManyToOne(() => Periode, (periode) => periode.devoirs)
  periode!: Periode;

  @Column()
  nom!: string; // ex: "Interrogation 1", "Devoir 1", "Composition"

  @Column({ type: "enum", enum: TypeDevoir })
  type!: TypeDevoir; // détermine le barème (/10 ou /20) et le coefficient (0,5 ou 1)

  @Column({ type: "date" })
  date!: string;

  // Règle « garder la meilleure note » : les devoirs de même type qui partagent
  // cet identifiant forment un groupe ; seule la meilleure note de chaque élève
  // dans le groupe compte pour la moyenne.
  @Column({ type: "uuid", nullable: true })
  groupeMeilleure!: string | null;

  @OneToMany(() => Note, (note) => note.devoir)
  notes!: Note[];
}
