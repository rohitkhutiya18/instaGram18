import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class ForgetPasswordEntity {
   @PrimaryGeneratedColumn("uuid")
   id!:string;

   @Column({ type: 'varchar', length: 60 })
   otp!:string;

   @Column()
   email!:string;

   @CreateDateColumn()
   createdAt!:Date

   @Column({type:'timestamp'})
   expiresAt!:Date;

   @Column({ type: 'int', default: 0 })
   attempts!:number;

   @Column({nullable:true})
   resetToken?:string;
}
